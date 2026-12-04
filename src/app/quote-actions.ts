"use server";

import { z } from "zod";
import { db, quoteRequests } from "@/db";
import { quote, type Billing } from "@/lib/pricing";
import { PLANS, fmtInr } from "@/lib/plans";
import { sendEmail } from "@/lib/email";
import { appUrl } from "@/lib/util";

export type QuoteState =
  | { status: "idle" }
  | { status: "error"; message: string }
  | { status: "manual"; name: string }
  | {
      status: "price";
      name: string;
      amount: number;
      period: "month" | "year" | "once";
      planLabel: string | null;
      attendeeHours: number;
      includes: string[];
    };

const schema = z.object({
  name: z.string().trim().min(2).max(80),
  email: z.email().transform((e) => e.toLowerCase()),
  company: z.string().trim().min(2).max(120),
  phone: z.string().trim().max(30).default(""),
  billing: z.enum(["monthly", "annual", "one_time"]),
  events: z.coerce.number().int().min(1).max(500),
  attendees: z.coerce.number().int().min(1).max(1_000_000),
  hours: z.coerce.number().min(0.5).max(72),
  recordingMonths: z.coerce.number().int().refine((n) => [0, 1, 3, 6, 12].includes(n)).default(0),
  replayPercent: z.coerce.number().int().refine((n) => [20, 50, 100].includes(n)).default(20),
  streamPlatforms: z.coerce.number().int().min(0).max(3).default(0),
  notes: z.string().trim().max(2000).default(""),
  website: z.string().max(0).optional(), // honeypot: real people leave it empty
});

function esc(s: string) {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}

const PERIOD_TEXT = { month: "per month", year: "per year", once: "one-time" } as const;

export async function requestQuote(_prev: QuoteState, formData: FormData): Promise<QuoteState> {
  const parsed = schema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) {
    if (formData.get("website")) return { status: "idle" }; // bot
    return { status: "error", message: "Please fill in your name, work email, organization and event details." };
  }
  const d = parsed.data;
  const billing = d.billing as Billing;
  const events = billing === "one_time" ? Math.max(1, d.events) : d.events;
  const hours = Math.round(d.hours * 10) / 10;
  const q = quote({ billing, events, attendees: d.attendees, hours, recordingMonths: d.recordingMonths, replayPercent: d.replayPercent, streamPlatforms: d.streamPlatforms });

  await db.insert(quoteRequests).values({
    name: d.name,
    email: d.email,
    company: d.company,
    phone: d.phone,
    billing,
    eventsPerMonth: events,
    attendeesPerEvent: d.attendees,
    hoursPerEvent: Math.round(hours * 10),
    recordingMonths: d.recordingMonths,
    replayPercent: d.replayPercent,
    streamPlatforms: d.streamPlatforms,
    notes: d.notes,
    quotedInr: q.kind === "price" ? q.amount : null,
    source: "website",
  });

  const usage = `${events} ${billing === "one_time" ? "event(s)" : "event(s) per month"} · ${d.attendees.toLocaleString("en-IN")} attendees · ${hours} h each${
    d.recordingMonths ? ` · recordings kept ${d.recordingMonths} month(s), replays for ~${d.replayPercent}% of attendees` : " · no recordings"
  }${d.streamPlatforms ? ` · also streamed to ${d.streamPlatforms} platform(s)` : ""}`;
  const priceText = q.kind === "price" ? `${fmtInr(q.amount)} ${PERIOD_TEXT[q.period]} + GST` : "Manual quote needed";

  // Tell the platform team (ADMIN_EMAILS, or the sending mailbox if none set).
  const admins = (process.env.ADMIN_EMAILS || process.env.SMTP_USER || "").split(",").map((e) => e.trim()).filter(Boolean);
  for (const to of admins) {
    await sendEmail(
      to,
      `New quote request: ${d.company} (${priceText})`,
      `<p><strong>${esc(d.name)}</strong> from <strong>${esc(d.company)}</strong> requested a quote.</p>
<p>${esc(d.email)}${d.phone ? ` · ${esc(d.phone)}` : ""}</p>
<p>${esc(usage)}<br>Billing: ${billing}<br>Shown: <strong>${priceText}</strong></p>
${d.notes ? `<p>Notes: ${esc(d.notes)}</p>` : ""}
<p><a href="${appUrl()}/admin/quotes">Open quote requests</a></p>`,
      { replyTo: d.email },
    );
  }

  // Confirmation to the customer.
  await sendEmail(
    d.email,
    q.kind === "price" ? `Your EventsNxt quote: ${priceText}` : "Your EventsNxt quote request",
    q.kind === "price"
      ? `<p>Hi ${esc(d.name)},</p><p>Thanks for your interest in EventsNxt. For ${esc(usage)}, your price is <strong>${priceText}</strong>${
          q.plan ? ` (our ${PLANS[q.plan].label} plan)` : ""
        }.</p><ul>${q.includes.map((i) => `<li>${esc(i)}</li>`).join("")}</ul><p>Reply to this email and we'll set up your workspace, or start free at <a href="${appUrl()}/signup">${appUrl()}/signup</a>.</p>`
      : `<p>Hi ${esc(d.name)},</p><p>Thanks for your interest in EventsNxt. For ${esc(usage)}, we'll prepare a custom quote and get back to you within one working day.</p>`,
  );

  if (q.kind === "manual") return { status: "manual", name: d.name };
  return {
    status: "price",
    name: d.name,
    amount: q.amount,
    period: q.period,
    planLabel: q.plan ? PLANS[q.plan].label : null,
    attendeeHours: q.attendeeHours,
    includes: q.includes,
  };
}
