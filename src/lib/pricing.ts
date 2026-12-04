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
const MUX_STORAGE_PER_MIN_MONTH = 0.003; // recordings kept, per minute per month
const LIVEKIT_EGRESS_PER_MIN = 0.02; // LiveKit Ship transcode/export (stage → Mux), per minute
const MUX_SIMULCAST_PER_MIN = 0.02; // per simulcast target, while broadcasting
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

/** Recordings and replays (customer prices, INR). */
const RECORDING_FEE_PER_HOUR = 300; // per recorded hour: covers broadcasting (LiveKit export + Mux input, ~₹292/h)
const STORAGE_PRICE_PER_HOUR_MONTH = 50; // per recorded hour, per month kept beyond the included period
const REPLAY_PRICE_PER_VIEWER_HOUR = 15; // per hour of replay watched beyond the included share
/** "Also stream to" YouTube/LinkedIn/Facebook (customer price, INR per platform per broadcast hour; cost ~₹114). */
const STREAM_PRICE_PER_PLATFORM_HOUR = 300;
export const INCLUDED_RECORDING_MONTHS = 1;
export const INCLUDED_REPLAY_PERCENT = 20; // replay viewing up to 20% of live attendee-hours is included

export type Billing = "monthly" | "annual" | "one_time";

export type QuoteInput = {
  billing: Billing;
  events: number; // per month, or in total for one_time
  attendees: number; // per event
  hours: number; // per event
  /** How long recordings are kept for replay: 0 = no recordings (default). First month included in the recording fee. */
  recordingMonths?: number;
  /** Replay viewing as a share of live attendee-hours (20 = included). */
  replayPercent?: number;
  /** Other platforms (YouTube, LinkedIn…) each session is also streamed to. */
  streamPlatforms?: number;
};

/** Extra charges for longer storage and heavier replay viewing (per month, or once for one_time). */
export function addOns(input: QuoteInput) {
  const months = input.recordingMonths ?? 0;
  const replayPct = months > 0 ? (input.replayPercent ?? INCLUDED_REPLAY_PERCENT) : 0;
  const recordedHours = months > 0 ? input.events * input.hours : 0;
  const attendeeHours = input.events * input.attendees * input.hours;
  const recording = recordedHours * RECORDING_FEE_PER_HOUR;
  const storage = Math.max(0, months - INCLUDED_RECORDING_MONTHS) * recordedHours * STORAGE_PRICE_PER_HOUR_MONTH;
  const replay = (attendeeHours * Math.max(0, replayPct - INCLUDED_REPLAY_PERCENT) * REPLAY_PRICE_PER_VIEWER_HOUR) / 100;
  // Streaming needs broadcasting; the recording fee already covers that, otherwise it's charged here.
  const platforms = input.streamPlatforms ?? 0;
  const streamHours = platforms > 0 ? input.events * input.hours : 0;
  const streaming = streamHours * (platforms * STREAM_PRICE_PER_PLATFORM_HOUR + (months > 0 ? 0 : RECORDING_FEE_PER_HOUR));
  return {
    recording,
    storage,
    replay,
    streaming,
    total: recording + storage + replay + streaming,
    months,
    replayPct,
    recordedHours,
    platforms,
    streamHours,
  };
}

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
      /** Plain-language list of what the price covers (no rates). */
      includes: string[];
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
  const months = input.recordingMonths ?? 0;
  const replayPct = input.replayPercent ?? INCLUDED_REPLAY_PERCENT;
  const candidates = BUYABLE_PLANS.filter((k) => {
    const p = PLANS[k];
    const rightKind = input.billing === "one_time" ? p.interval === null : p.interval === "month";
    return (
      rightKind &&
      input.events <= p.maxEvents &&
      input.attendees <= p.maxAttendeesPerEvent &&
      input.hours <= p.hoursPerEvent &&
      months <= p.replayMonths &&
      (input.streamPlatforms ?? 0) <= p.streamTargets &&
      (months === 0 || replayPct <= INCLUDED_REPLAY_PERCENT)
    );
  });
  candidates.sort((a, b) => PLANS[a].priceInr - PLANS[b].priceInr);
  return candidates[0] ?? null;
}

function includesList(input: QuoteInput, a: ReturnType<typeof addOns>) {
  const list = [
    `${input.events} ${input.events === 1 ? "event" : "events"}${input.billing === "one_time" ? "" : " per month"} for up to ${input.attendees.toLocaleString("en-IN")} attendees, ${input.hours} h each`,
  ];
  if (input.attendees > 300) list.push("Broadcast mode for large audiences");
  if (a.months > 0) {
    list.push(`Recordings kept ${a.months} ${a.months === 1 ? "month" : "months"} for replay`);
    list.push(
      a.replayPct <= INCLUDED_REPLAY_PERCENT
        ? "Replay viewing for up to 1 in 5 attendees"
        : a.replayPct >= 100
          ? "Replay viewing for every attendee"
          : `Replay viewing for about ${a.replayPct}% of attendees`,
    );
  }
  if (a.platforms > 0) {
    list.push(`Also streamed live to ${a.platforms === 1 ? "1 other platform" : `${a.platforms} other platforms`} (YouTube, LinkedIn, Facebook)`);
  }
  return list;
}

export function quote(input: QuoteInput): Quote {
  const attendeeHours = Math.round(input.events * input.attendees * input.hours);
  if (input.attendees > AUTO_QUOTE_MAX_ATTENDEES) {
    return { kind: "manual", attendeeHours, reason: "sessions larger than 1,000 attendees" };
  }
  if (attendeeHours > AUTO_QUOTE_MAX_ATTENDEE_HOURS) {
    return { kind: "manual", attendeeHours, reason: "high-volume usage" };
  }

  const a = addOns(input);
  const usagePrice = graduated(attendeeHours) + a.total;
  const plan = cheapestPlanFor(input);
  const includes = includesList(input, a);

  if (input.billing === "one_time") {
    let amount = prettyPrice(Math.max(MIN_ONE_TIME, usagePrice));
    const usePlan = plan && PLANS[plan].priceInr <= amount ? plan : null;
    if (usePlan) amount = PLANS[usePlan].priceInr;
    return { kind: "price", attendeeHours, amount, period: "once", plan: usePlan, includes };
  }

  let monthly = prettyPrice(Math.max(MIN_MONTHLY, usagePrice));
  const usePlan = plan && PLANS[plan].priceInr <= monthly ? plan : null;
  if (usePlan) monthly = PLANS[usePlan].priceInr;

  if (input.billing === "annual") {
    return { kind: "price", attendeeHours, amount: monthly * ANNUAL_MONTHS_CHARGED, period: "year", plan: usePlan, includes };
  }
  return { kind: "price", attendeeHours, amount: monthly, period: "month", plan: usePlan, includes };
}

/* ---------- Internal numbers for the admin quote tool ---------- */

export function costPerAttendeeHour() {
  return {
    livekit: (60 * LIVEKIT_PER_MIN + GB_PER_VIEWER_HOUR * LIVEKIT_PER_GB) * INR_PER_USD,
    mux: 60 * MUX_DELIVERY_PER_MIN * INR_PER_USD,
    /** Per hour of broadcasting: LiveKit export of the stage + Mux live input. */
    broadcastPerHour: 60 * (LIVEKIT_EGRESS_PER_MIN + MUX_INPUT_PER_MIN) * INR_PER_USD,
    storagePerHourMonth: 60 * MUX_STORAGE_PER_MIN_MONTH * INR_PER_USD,
    replayPerViewerHour: 60 * MUX_DELIVERY_PER_MIN * INR_PER_USD,
    /** Per platform, per hour of broadcasting. */
    simulcastPerHour: 60 * MUX_SIMULCAST_PER_MIN * INR_PER_USD,
  };
}

/**
 * Full working for one month of usage (or one pass for one_time) at a given price.
 * `typical` = share of attendee-hours actually used (half attend, watch 3/4 → 0.375).
 * The LiveKit column has no recordings (recording needs broadcast mode); the Mux column
 * includes broadcasting, recording storage (steady state) and replay delivery.
 */
export function breakdown(input: QuoteInput, monthlyPrice: number, typical = 0.375) {
  const c = costPerAttendeeHour();
  const a = addOns(input);
  const attendeeHours = input.events * input.attendees * input.hours;
  // Mux column assumes every session is broadcast (needed for recording and for big audiences).
  const broadcastHours = input.events * input.hours;
  const fee = monthlyPrice * PAYMENT_FEE;
  const storageCost = a.recordedHours * a.months * c.storagePerHourMonth;
  const simulcastCost = a.streamHours * a.platforms * c.simulcastPerHour;
  // Streaming needs broadcasting even when the audience is on the LiveKit stage.
  const livekitBroadcastCost = a.platforms > 0 ? a.streamHours * c.broadcastPerHour : 0;
  const scenario = (usage: number) => {
    const livekit = attendeeHours * usage * c.livekit + livekitBroadcastCost + simulcastCost;
    const replayCost = attendeeHours * usage * (a.replayPct / 100) * c.replayPerViewerHour;
    const mux = attendeeHours * usage * c.mux + broadcastHours * c.broadcastPerHour + storageCost + replayCost + simulcastCost;
    const m = (cost: number) => (monthlyPrice > 0 ? (monthlyPrice - fee - cost) / monthlyPrice : 0);
    return { livekitCost: livekit, muxCost: mux, replayCost, livekitMargin: m(livekit), muxMargin: m(mux) };
  };
  return {
    attendeeHours,
    perAttendeeHourPrice: attendeeHours ? monthlyPrice / attendeeHours : 0,
    paymentFee: fee,
    storageCost,
    simulcastCost,
    addOns: a,
    full: scenario(1),
    typical: scenario(typical),
    costs: c,
    needsBroadcast: input.attendees > 1000,
    needsRecording: a.months > 0,
  };
}
