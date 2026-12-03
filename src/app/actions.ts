"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import bcrypt from "bcryptjs";
import { and, count, eq } from "drizzle-orm";
import { z } from "zod";
import { db, events, memberships, quoteRequests, registrations, rooms, sessions, users, workspaces } from "@/db";
import { assertMember, createSession, destroySession, getUserId, requireUser } from "@/lib/auth";
import { sendEmail } from "@/lib/email";
import { appUrl, fmtDateTime, parseLocal, shortId, slugify, TIMEZONES, token } from "@/lib/util";
import { createMuxLiveStream } from "@/lib/mux";
import { isAdminEmail, requireAdmin } from "@/lib/admin";
import { PLANS } from "@/lib/plans";

/* ---------------- Auth ---------------- */

const signupSchema = z.object({
  name: z.string().trim().min(2),
  email: z.email().transform((e) => e.toLowerCase()),
  password: z.string().min(8),
  company: z.string().trim().min(2),
});

export async function signup(formData: FormData) {
  const parsed = signupSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) redirect("/signup?error=Please+fill+every+field+(password+8%2B+characters)");
  const { name, email, password, company } = parsed.data;

  const existing = await db.select({ id: users.id }).from(users).where(eq(users.email, email)).limit(1);
  if (existing[0]) redirect("/signup?error=That+email+is+already+registered");

  const userId = await db.transaction(async (tx) => {
    const [u] = await tx
      .insert(users)
      .values({ name, email, passwordHash: await bcrypt.hash(password, 10) })
      .returning({ id: users.id });
    const [w] = await tx
      .insert(workspaces)
      .values({
        name: company,
        slug: `${slugify(company)}-${shortId()}`,
        contactEmail: email,
        plan: "free",
        maxEvents: PLANS.free.maxEvents,
        maxAttendeesPerEvent: PLANS.free.maxAttendeesPerEvent,
      })
      .returning({ id: workspaces.id });
    await tx.insert(memberships).values({ userId: u.id, workspaceId: w.id, role: "owner" });
    return u.id;
  });

  await createSession(userId);
  redirect("/dashboard");
}

export async function login(formData: FormData) {
  const email = String(formData.get("email") ?? "").toLowerCase().trim();
  const password = String(formData.get("password") ?? "");
  const [u] = await db.select().from(users).where(eq(users.email, email)).limit(1);
  if (!u || !(await bcrypt.compare(password, u.passwordHash))) redirect("/login?error=Wrong+email+or+password");
  await createSession(u.id);
  redirect("/dashboard");
}

export async function logout() {
  await destroySession();
  redirect("/");
}

/* ---------------- Events ---------------- */

const eventSchema = z.object({
  title: z.string().trim().min(3),
  description: z.string().trim().default(""),
  startsAt: z.string(),
  endsAt: z.string(),
  timezone: z.string().refine((t) => TIMEZONES.includes(t)).default("Asia/Kolkata"),
  capacity: z.coerce.number().int().positive().optional().or(z.literal("").transform(() => undefined)),
  requiresApproval: z.string().optional(),
});

export async function createEvent(formData: FormData) {
  const { workspace, user } = await requireUser();
  const parsed = eventSchema.safeParse(Object.fromEntries(formData));
  const startsAt = parsed.success ? parseLocal(parsed.data.startsAt, parsed.data.timezone) : null;
  const endsAt = parsed.success ? parseLocal(parsed.data.endsAt, parsed.data.timezone) : null;
  if (!parsed.success || !startsAt || !endsAt || endsAt <= startsAt) {
    redirect("/dashboard?error=Check+the+title+and+that+the+end+time+is+after+the+start");
  }

  const [{ n }] = await db.select({ n: count() }).from(events).where(eq(events.workspaceId, workspace.id));
  if (n >= workspace.maxEvents && !isAdminEmail(user.email)) redirect("/dashboard?error=Your+plan's+event+limit+is+reached.+Upgrade+in+Billing.");

  const d = parsed.data;
  const [e] = await db
    .insert(events)
    .values({
      workspaceId: workspace.id,
      title: d.title,
      slug: `${slugify(d.title)}-${shortId()}`,
      description: d.description,
      startsAt,
      endsAt,
      timezone: d.timezone,
      capacity: d.capacity ?? null,
      requiresApproval: d.requiresApproval === "on",
    })
    .returning({ id: events.id });
  redirect(`/dashboard/events/${e.id}`);
}

async function loadOwnedEvent(eventId: string) {
  const userId = await getUserId();
  if (!userId) redirect("/login");
  const [e] = await db.select().from(events).where(eq(events.id, eventId)).limit(1);
  if (!e) throw new Error("Event not found");
  await assertMember(userId, e.workspaceId);
  return e;
}

export async function setEventStatus(eventId: string, status: "draft" | "published" | "live" | "ended") {
  await loadOwnedEvent(eventId);
  await db.update(events).set({ status }).where(eq(events.id, eventId));
  revalidatePath(`/dashboard/events/${eventId}`);
}

const sessionSchema = z.object({
  title: z.string().trim().min(2),
  type: z.enum(["webinar", "panel", "keynote", "breakout"]),
  track: z.string().trim().default("Main stage"),
  startsAt: z.string(),
  endsAt: z.string(),
  speakers: z.string().trim().default(""),
  breakoutRooms: z.coerce.number().int().min(1).max(50).default(4),
});

export async function addSession(eventId: string, formData: FormData) {
  const e = await loadOwnedEvent(eventId);
  const parsed = sessionSchema.safeParse(Object.fromEntries(formData));
  const startsAt = parsed.success ? parseLocal(parsed.data.startsAt, e.timezone) : null;
  const endsAt = parsed.success ? parseLocal(parsed.data.endsAt, e.timezone) : null;
  if (!parsed.success || !startsAt || !endsAt || endsAt <= startsAt) {
    redirect(`/dashboard/events/${eventId}?error=Check+the+session+fields+and+times`);
  }
  const d = parsed.data;

  const [s] = await db
    .insert(sessions)
    .values({ eventId, title: d.title, type: d.type, track: d.track || "Main stage", startsAt, endsAt, speakers: d.speakers })
    .returning();

  if (d.type === "breakout") {
    await db.insert(rooms).values(
      Array.from({ length: d.breakoutRooms }, (_, i) => ({ sessionId: s.id, name: `Room ${i + 1}`, capacity: 25 })),
    );
  } else {
    await db.insert(rooms).values({ sessionId: s.id, name: "Stage", capacity: 10000 });
  }
  revalidatePath(`/dashboard/events/${eventId}`);
}

export async function deleteSession(eventId: string, sessionId: string) {
  await loadOwnedEvent(eventId);
  await db.delete(sessions).where(and(eq(sessions.id, sessionId), eq(sessions.eventId, eventId)));
  revalidatePath(`/dashboard/events/${eventId}`);
}

export async function addBreakoutRoom(eventId: string, sessionId: string, formData: FormData) {
  await loadOwnedEvent(eventId);
  const name = String(formData.get("name") ?? "").trim() || `Room ${shortId(2)}`;
  await db.insert(rooms).values({ sessionId, name });
  revalidatePath(`/dashboard/events/${eventId}`);
}

/** Creates a Mux live stream for a keynote so it can be broadcast to large audiences. */
export async function enableKeynoteBroadcast(eventId: string, sessionId: string) {
  await loadOwnedEvent(eventId);
  const stream = await createMuxLiveStream();
  if (!stream) redirect(`/dashboard/events/${eventId}?error=Add+MUX_TOKEN_ID+and+MUX_TOKEN_SECRET+to+enable+broadcasts`);
  await db
    .update(sessions)
    .set({ muxLiveStreamId: stream.id, muxStreamKey: stream.streamKey, muxPlaybackId: stream.playbackId })
    .where(and(eq(sessions.id, sessionId), eq(sessions.eventId, eventId)));
  revalidatePath(`/dashboard/events/${eventId}`);
}

export async function setRegistrationStatus(eventId: string, registrationId: string, status: "approved" | "rejected") {
  const e = await loadOwnedEvent(eventId);
  const [r] = await db
    .update(registrations)
    .set({ status })
    .where(and(eq(registrations.id, registrationId), eq(registrations.eventId, eventId)))
    .returning();
  if (r && status === "approved") {
    const [org] = await db
      .select({ name: workspaces.name, contactEmail: workspaces.contactEmail })
      .from(workspaces)
      .where(eq(workspaces.id, e.workspaceId))
      .limit(1);
    await sendEmail(
      r.email,
      `You're in: ${e.title}`,
      joinEmailHtml(org, e.title, e.slug, r.accessToken, e.startsAt, e.timezone),
      organizerEmailOpts(org),
    );
  }
  revalidatePath(`/dashboard/events/${eventId}`);
}

/* ---------------- Public registration ---------------- */

const regSchema = z.object({
  name: z.string().trim().min(2),
  email: z.email().transform((e) => e.toLowerCase()),
  organization: z.string().trim().default(""),
  jobTitle: z.string().trim().default(""),
  utmSource: z.string().optional(),
  utmMedium: z.string().optional(),
  utmCampaign: z.string().optional(),
  ref: z.string().optional(),
});

function esc(s: string) {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}

type Organizer = { name: string; contactEmail: string | null };

/** Sender name and Reply-To for emails sent on behalf of an organizer. */
function organizerEmailOpts(org: Organizer) {
  return { fromName: org.name, replyTo: org.contactEmail };
}

function contactLine(org: Organizer) {
  return org.contactEmail
    ? `<p style="color:#64748b;font-size:13px">Questions? Reply to this email to reach ${esc(org.name)}.</p>`
    : "";
}

function joinEmailHtml(org: Organizer, title: string, slug: string, accessToken: string, startsAt: Date, tz: string) {
  const link = `${appUrl()}/e/${slug}/join?t=${accessToken}`;
  return `<p>You're registered for <strong>${esc(title)}</strong> by ${esc(org.name)}, starting ${fmtDateTime(startsAt, tz)} (${tz}).</p>
<p>Your personal join link (don't share it):<br><a href="${link}">${link}</a></p>
${contactLine(org)}`;
}

function pendingEmailHtml(org: Organizer, title: string) {
  return `<p>Thanks! ${esc(org.name)} will review your registration for <strong>${esc(title)}</strong> and email you a join link.</p>
${contactLine(org)}`;
}

export async function register(slug: string, formData: FormData) {
  const [e] = await db
    .select({ event: events, workspace: workspaces })
    .from(events)
    .innerJoin(workspaces, eq(workspaces.id, events.workspaceId))
    .where(eq(events.slug, slug))
    .limit(1);
  if (!e || e.event.status === "draft" || e.event.status === "ended") redirect(`/e/${slug}?error=Registration+is+closed`);

  const parsed = regSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) redirect(`/e/${slug}?error=Please+enter+your+name+and+a+valid+email`);
  const d = parsed.data;

  const [{ n }] = await db
    .select({ n: count() })
    .from(registrations)
    .where(eq(registrations.eventId, e.event.id));
  const limit = Math.min(e.event.capacity ?? Infinity, e.workspace.maxAttendeesPerEvent);
  if (n >= limit) redirect(`/e/${slug}?error=Sorry,+this+event+is+full`);

  const accessToken = token();
  const status = e.event.requiresApproval ? "pending" : "approved";
  const inserted = await db
    .insert(registrations)
    .values({
      eventId: e.event.id,
      name: d.name,
      email: d.email,
      organization: d.organization,
      jobTitle: d.jobTitle,
      status,
      accessToken,
      utmSource: d.utmSource || null,
      utmMedium: d.utmMedium || null,
      utmCampaign: d.utmCampaign || null,
      referredBy: d.ref || null,
    })
    .onConflictDoNothing()
    .returning({ id: registrations.id });

  if (!inserted[0]) redirect(`/e/${slug}/registered?already=1`);

  if (status === "approved") {
    await sendEmail(
      d.email,
      `You're in: ${e.event.title}`,
      joinEmailHtml(e.workspace, e.event.title, slug, accessToken, e.event.startsAt, e.event.timezone),
      organizerEmailOpts(e.workspace),
    );
    redirect(`/e/${slug}/registered?t=${accessToken}`);
  }
  await sendEmail(
    d.email,
    `Registration received: ${e.event.title}`,
    pendingEmailHtml(e.workspace, e.event.title),
    organizerEmailOpts(e.workspace),
  );
  redirect(`/e/${slug}/registered?pending=1`);
}

/* ---------------- Email check ---------------- */

/** Sends a test email to the signed-in organizer so they can confirm the mail settings work. */
export async function sendTestEmail() {
  const { user, workspace } = await requireUser();
  try {
    await sendEmail(
      user.email,
      "EventsNxt test email",
      `<p>Hi ${esc(user.name)},</p><p>Your EventsNxt email settings are working.</p>
<p>Attendee emails will show as <strong>"${esc(workspace.name)} via EventsNxt"</strong>, and replies will go to
<strong>${esc(workspace.contactEmail ?? "(no contact email set)")}</strong>. Try replying to this email to check.</p>`,
      { ...organizerEmailOpts(workspace), throwOnError: true },
    );
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    redirect(`/dashboard?emailError=${encodeURIComponent(msg.slice(0, 200))}`);
  }
  redirect(`/dashboard?emailSent=${encodeURIComponent(user.email)}`);
}

/* ---------------- Workspace settings ---------------- */

const settingsSchema = z.object({
  name: z.string().trim().min(2).max(80),
  contactEmail: z.email().transform((e) => e.toLowerCase()),
  brandColor: z.string().regex(/^#[0-9a-fA-F]{6}$/),
});

export async function updateWorkspaceSettings(formData: FormData) {
  const { workspace, role } = await requireUser();
  if (role !== "owner") redirect("/dashboard/settings?error=Only+the+workspace+owner+can+change+settings");
  const parsed = settingsSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) redirect("/dashboard/settings?error=Check+the+name,+email+and+color");
  await db.update(workspaces).set(parsed.data).where(eq(workspaces.id, workspace.id));
  revalidatePath("/dashboard", "layout");
  redirect("/dashboard/settings?saved=1");
}

/* ---------------- Platform admin ---------------- */

const adminPlanSchema = z.object({
  workspaceId: z.uuid(),
  plan: z.enum(["free", "starter", "growth", "pro", "enterprise", "one_time"]),
  maxEvents: z.coerce.number().int().min(0).max(100000),
  maxAttendeesPerEvent: z.coerce.number().int().min(0).max(1000000),
  months: z.coerce.number().int().min(0).max(36),
});

/** Admin-only: set a workspace's plan and limits by hand (e.g. invoiced enterprise customers). */
export async function adminSetPlan(formData: FormData) {
  await requireAdmin();
  const parsed = adminPlanSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) redirect("/admin?error=Check+the+values");
  const d = parsed.data;
  await db
    .update(workspaces)
    .set({
      plan: d.plan,
      maxEvents: d.maxEvents,
      maxAttendeesPerEvent: d.maxAttendeesPerEvent,
      planRenewsAt: d.months > 0 ? new Date(Date.now() + d.months * 31 * 86400_000) : null,
    })
    .where(eq(workspaces.id, d.workspaceId));
  revalidatePath("/admin");
  redirect("/admin?saved=1");
}

/* ---------------- Admin: quotes ---------------- */

const adminQuoteSchema = z.object({
  name: z.string().trim().min(1).max(80),
  email: z.email().transform((e) => e.toLowerCase()),
  company: z.string().trim().min(1).max(120),
  phone: z.string().trim().max(30).default(""),
  billing: z.enum(["monthly", "annual", "one_time"]),
  events: z.coerce.number().int().min(1).max(10000),
  attendees: z.coerce.number().int().min(1).max(10_000_000),
  hours: z.coerce.number().min(0.5).max(720),
  price: z.coerce.number().int().min(0),
  notes: z.string().trim().max(2000).default(""),
});

/** Admin-only: record a quote prepared by hand (e.g. from an email or WhatsApp enquiry). */
export async function adminSaveQuote(formData: FormData) {
  await requireAdmin();
  const parsed = adminQuoteSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) redirect("/admin/quotes?error=Fill+in+name,+email,+organization+and+price");
  const d = parsed.data;
  await db.insert(quoteRequests).values({
    name: d.name,
    email: d.email,
    company: d.company,
    phone: d.phone,
    billing: d.billing,
    eventsPerMonth: d.events,
    attendeesPerEvent: d.attendees,
    hoursPerEvent: Math.round(d.hours * 10),
    notes: d.notes,
    quotedInr: d.price,
    source: "admin",
  });
  revalidatePath("/admin/quotes");
  redirect("/admin/quotes?saved=1");
}

/** Admin-only: track a quote through the sales pipeline. */
export async function adminSetQuoteStatus(quoteId: string, status: "new" | "contacted" | "won" | "lost") {
  await requireAdmin();
  await db.update(quoteRequests).set({ status }).where(eq(quoteRequests.id, quoteId));
  revalidatePath("/admin/quotes");
}
