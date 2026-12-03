/**
 * Commercial plans. Prices are placeholders: change them to suit your market.
 * Limits are copied onto the workspace when a plan is purchased.
 */
export const PLANS = {
  free: { label: "Free trial", priceInr: 0, maxEvents: 2, maxAttendeesPerEvent: 100, interval: null },
  one_time: { label: "Single event pass", priceInr: 14999, maxEvents: 1, maxAttendeesPerEvent: 1000, interval: null },
  starter: { label: "Starter", priceInr: 9999, maxEvents: 5, maxAttendeesPerEvent: 500, interval: "month" },
  pro: { label: "Pro", priceInr: 29999, maxEvents: 25, maxAttendeesPerEvent: 3000, interval: "month" },
  enterprise: { label: "Enterprise", priceInr: 0, maxEvents: 1000, maxAttendeesPerEvent: 50000, interval: "year" },
} as const;

export type PlanKey = keyof typeof PLANS;
