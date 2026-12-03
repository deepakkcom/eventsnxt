import "server-only";
import { ANNUAL_MONTHS_CHARGED, BUYABLE_PLANS, PLANS, type PlanKey } from "@/lib/plans";

/**
 * Quote formula. Server-only: customers see the final price, never the costs or margins.
 *
 * Usage is measured in attendee-hours (events × attendees × hours), assuming every attendee
 * watches the whole event, so quotes stay profitable even at full attendance.
 */

/** Rupees per US dollar used for cost estimates. Override with PRICING_INR_PER_USD on Render. */
export const INR_PER_USD = Number(process.env.PRICING_INR_PER_USD ?? 95);

// Provider list prices (USD), checked Dec 2026.
const LIVEKIT_PER_MIN = 0.0005; // LiveKit Ship overage, per participant-minute
const LIVEKIT_PER_GB = 0.12; // LiveKit Ship downstream data
const GB_PER_VIEWER_HOUR = 0.5; // ~1.1 Mbps adaptive 720p (assumption)
const MUX_DELIVERY_PER_MIN = 0.001; // per viewer-minute after the free allowance
const MUX_INPUT_PER_MIN = 0.03125; // live input, 1080p
const PAYMENT_FEE = 0.0236; // Razorpay ~2% + 18% GST on the fee

/**
 * Graduated price per attendee-hour (INR). The first tier matches the standard plans
 * (₹9,999 / 450 attendee-hours), so a custom quote never undercuts a plan for the same usage.
 * Above the last tier, quotes are prepared manually.
 */
const RATE_TIERS = [
  { upTo: 3000, rate: 22.22 },
  { upTo: 10000, rate: 21 },
];
export const AUTO_QUOTE_MAX_ATTENDEE_HOURS = 10000;
/** Sessions bigger than this need the broadcast setup, so they get a manual quote. */
export const AUTO_QUOTE_MAX_ATTENDEES = 1000;
const MIN_MONTHLY = 9999;
const MIN_ONE_TIME = 9999;

export type Billing = "monthly" | "annual" | "one_time";

export type QuoteInput = {
  billing: Billing;
  events: number; // per month, or in total for one_time
  attendees: number; // per event
  hours: number; // per event
};

export type Quote =
  | { kind: "manual"; attendeeHours: number; reason: string }
  | {
      kind: "price";
      attendeeHours: number;
      /** What the customer pays per billing period (month, year, or once). */
      amount: number;
      period: "month" | "year" | "once";
      /** A standard plan that covers this usage at the same or lower price. */
      plan: PlanKey | null;
    };

/** Rounds up to a "x,999" price. */
function prettyPrice(n: number) {
  return Math.ceil((n + 1) / 1000) * 1000 - 1;
}

function graduated(attendeeHours: number) {
  let total = 0;
  let prev = 0;
  for (const t of RATE_TIERS) {
    const slice = Math.max(0, Math.min(attendeeHours, t.upTo) - prev);
    total += slice * t.rate;
    prev = t.upTo;
    if (attendeeHours <= t.upTo) break;
  }
  return total;
}

function cheapestPlanFor(input: QuoteInput): PlanKey | null {
  const candidates = BUYABLE_PLANS.filter((k) => {
    const p = PLANS[k];
    const rightKind = input.billing === "one_time" ? p.interval === null : p.interval === "month";
    return rightKind && input.events <= p.maxEvents && input.attendees <= p.maxAttendeesPerEvent && input.hours <= p.hoursPerEvent;
  });
  candidates.sort((a, b) => PLANS[a].priceInr - PLANS[b].priceInr);
  return candidates[0] ?? null;
}

export function quote(input: QuoteInput): Quote {
  const attendeeHours = Math.round(input.events * input.attendees * input.hours);
  if (input.attendees > AUTO_QUOTE_MAX_ATTENDEES) {
    return { kind: "manual", attendeeHours, reason: "sessions larger than 1,000 attendees" };
  }
  if (attendeeHours > AUTO_QUOTE_MAX_ATTENDEE_HOURS) {
    return { kind: "manual", attendeeHours, reason: "high-volume usage" };
  }

  const usagePrice = graduated(attendeeHours);
  const plan = cheapestPlanFor(input);

  if (input.billing === "one_time") {
    let amount = prettyPrice(Math.max(MIN_ONE_TIME, usagePrice));
    if (plan && PLANS[plan].priceInr <= amount) amount = PLANS[plan].priceInr;
    return { kind: "price", attendeeHours, amount, period: "once", plan: plan && PLANS[plan].priceInr <= amount ? plan : null };
  }

  let monthly = prettyPrice(Math.max(MIN_MONTHLY, usagePrice));
  const usePlan = plan && PLANS[plan].priceInr <= monthly ? plan : null;
  if (usePlan) monthly = PLANS[usePlan].priceInr;

  if (input.billing === "annual") {
    return { kind: "price", attendeeHours, amount: monthly * ANNUAL_MONTHS_CHARGED, period: "year", plan: usePlan };
  }
  return { kind: "price", attendeeHours, amount: monthly, period: "month", plan: usePlan };
}

/* ---------- Internal numbers for the admin quote tool ---------- */

export function costPerAttendeeHour() {
  return {
    livekit: (60 * LIVEKIT_PER_MIN + GB_PER_VIEWER_HOUR * LIVEKIT_PER_GB) * INR_PER_USD,
    mux: 60 * MUX_DELIVERY_PER_MIN * INR_PER_USD,
    muxInputPerBroadcastHour: 60 * MUX_INPUT_PER_MIN * INR_PER_USD,
  };
}

/**
 * Full working for one month of usage at a given monthly price.
 * `typical` = share of attendee-hours actually used (half attend, watch 3/4 → 0.375).
 */
export function breakdown(input: QuoteInput, monthlyPrice: number, typical = 0.375) {
  const c = costPerAttendeeHour();
  const attendeeHours = input.events * input.attendees * input.hours;
  const broadcastHours = input.events * input.hours;
  const fee = monthlyPrice * PAYMENT_FEE;
  const scenario = (usage: number) => {
    const livekit = attendeeHours * usage * c.livekit;
    const mux = attendeeHours * usage * c.mux + broadcastHours * c.muxInputPerBroadcastHour;
    const m = (cost: number) => (monthlyPrice > 0 ? (monthlyPrice - fee - cost) / monthlyPrice : 0);
    return { livekitCost: livekit, muxCost: mux, livekitMargin: m(livekit), muxMargin: m(mux) };
  };
  return {
    attendeeHours,
    perAttendeeHourPrice: attendeeHours ? monthlyPrice / attendeeHours : 0,
    paymentFee: fee,
    full: scenario(1),
    typical: scenario(typical),
    costs: c,
    needsBroadcast: input.attendees > 1000,
  };
}
