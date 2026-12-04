import "server-only";
import { createHmac, timingSafeEqual } from "crypto";
import Razorpay from "razorpay";
import { eq } from "drizzle-orm";
import { db, payments, workspaces } from "@/db";
import { PLANS, type PlanKey } from "@/lib/plans";

export function razorpay() {
  const key_id = process.env.RAZORPAY_KEY_ID;
  const key_secret = process.env.RAZORPAY_KEY_SECRET;
  if (!key_id || !key_secret) return null;
  return new Razorpay({ key_id, key_secret });
}

export function verifyRazorpaySignature(orderId: string, paymentId: string, signature: string) {
  const expected = createHmac("sha256", process.env.RAZORPAY_KEY_SECRET ?? "")
    .update(`${orderId}|${paymentId}`)
    .digest("hex");
  const a = Buffer.from(expected);
  const b = Buffer.from(signature);
  return a.length === b.length && timingSafeEqual(a, b);
}

/** Applies a paid plan to a workspace. Idempotent on the provider reference. */
export async function applyPlan(opts: {
  workspaceId: string;
  plan: PlanKey;
  provider: "razorpay" | "stripe";
  providerRef: string;
  amountMinor: number;
  currency: string;
}) {
  const p = PLANS[opts.plan];
  const renews = p.interval === "month" ? 31 : p.interval === "year" ? 366 : 90; // one-time pass: 90 days
  await db.transaction(async (tx) => {
    const inserted = await tx
      .insert(payments)
      .values({
        workspaceId: opts.workspaceId,
        provider: opts.provider,
        providerRef: opts.providerRef,
        plan: opts.plan,
        amountMinor: opts.amountMinor,
        currency: opts.currency,
      })
      .onConflictDoNothing()
      .returning({ id: payments.id });
    if (!inserted[0]) return; // already processed
    await tx
      .update(workspaces)
      .set({
        plan: opts.plan,
        maxEvents: p.maxEvents,
        maxAttendeesPerEvent: p.maxAttendeesPerEvent,
        replayMonths: p.replayMonths,
        maxSeats: p.teamSeats,
        maxStreamTargets: p.streamTargets,
        planRenewsAt: new Date(Date.now() + renews * 86400_000),
      })
      .where(eq(workspaces.id, opts.workspaceId));
  });
}
