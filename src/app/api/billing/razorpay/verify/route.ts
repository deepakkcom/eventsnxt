import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { applyPlan, razorpay, verifyRazorpaySignature } from "@/lib/billing";
import type { PlanKey } from "@/lib/plans";

const body = z.object({
  razorpay_order_id: z.string(),
  razorpay_payment_id: z.string(),
  razorpay_signature: z.string(),
});

/** Called by the checkout after payment. Checks the signature, then upgrades the workspace. */
export async function POST(req: Request) {
  const { workspace } = await requireUser();
  const rp = razorpay();
  const parsed = body.safeParse(await req.json().catch(() => null));
  if (!rp || !parsed.success) return NextResponse.json({ error: "Bad request" }, { status: 400 });
  const { razorpay_order_id, razorpay_payment_id, razorpay_signature } = parsed.data;

  if (!verifyRazorpaySignature(razorpay_order_id, razorpay_payment_id, razorpay_signature)) {
    return NextResponse.json({ error: "Invalid signature" }, { status: 400 });
  }

  // Trust the order as stored at Razorpay, not anything sent by the browser.
  const order = await rp.orders.fetch(razorpay_order_id);
  const notes = (order.notes ?? {}) as Record<string, string>;
  if (notes.workspaceId !== workspace.id) return NextResponse.json({ error: "Order mismatch" }, { status: 403 });

  await applyPlan({
    workspaceId: workspace.id,
    plan: notes.plan as PlanKey,
    provider: "razorpay",
    providerRef: razorpay_payment_id,
    amountMinor: Number(order.amount),
    currency: order.currency,
  });
  return NextResponse.json({ ok: true });
}
