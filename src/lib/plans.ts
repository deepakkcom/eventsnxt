/**
 * Commercial plans (prices in INR, excluding 18% GST).
 *
 * Priced at roughly ₹20–22 per included attendee-hour (attendees × hours watched), against a
 * delivery cost of about ₹8.55 (LiveKit) or ₹5.70 (Mux broadcast) per attendee-hour at ₹95/USD.
 * That keeps ~55–60% margin even if every attendee watches every minute, and ~80%+ at typical attendance.
 * See README "Pricing model" for the working.
 *
 * Limits are copied onto a workspace when a plan is bought, so one customer can be adjusted in /admin.
 */
export const PLANS = {
  free: {
    label: "Free trial",
    priceInr: 0,
    maxEvents: 1,
    maxAttendeesPerEvent: 50,
    hoursPerEvent: 1,
    interval: null,
    replayMonths: 0,
    blurb: "Try the platform with a small event",
  },
  starter: {
    label: "Starter",
    priceInr: 9999,
    maxEvents: 3,
    maxAttendeesPerEvent: 100,
    hoursPerEvent: 1.5,
    interval: "month",
    replayMonths: 0,
    blurb: "Regular webinars for a growing audience",
  },
  growth: {
    label: "Growth",
    priceInr: 24999,
    maxEvents: 5,
    maxAttendeesPerEvent: 150,
    hoursPerEvent: 1.5,
    interval: "month",
    replayMonths: 2,
    blurb: "Panels, talks and breakouts every week",
  },
  pro: {
    label: "Pro",
    priceInr: 59999,
    maxEvents: 6,
    maxAttendeesPerEvent: 300,
    hoursPerEvent: 1.5,
    interval: "month",
    replayMonths: 3,
    blurb: "Larger audiences and flagship sessions",
  },
  one_time: {
    label: "Single event pass",
    priceInr: 19999,
    maxEvents: 1,
    maxAttendeesPerEvent: 500,
    hoursPerEvent: 2,
    interval: null,
    replayMonths: 1,
    blurb: "One conference or summit, no subscription",
  },
  enterprise: {
    label: "Enterprise",
    priceInr: 0, // custom quote
    maxEvents: 1000,
    maxAttendeesPerEvent: 50000,
    hoursPerEvent: 8,
    interval: "year",
    replayMonths: 12,
    blurb: "Custom limits, SSO, invoicing and support",
  },
} as const;

export type PlanKey = keyof typeof PLANS;

/** Plans a customer can buy online, in display order. */
export const BUYABLE_PLANS = ["starter", "growth", "pro", "one_time"] as const satisfies readonly PlanKey[];

/** Annual billing: pay for 10 months, get 12. */
export const ANNUAL_MONTHS_CHARGED = 10;

export function fmtInr(n: number) {
  return `₹${Math.round(n).toLocaleString("en-IN")}`;
}
