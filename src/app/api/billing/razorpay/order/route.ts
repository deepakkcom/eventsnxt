import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { razorpay } from "@/lib/billing";
import { PLANS } from "@/lib/plans";

const body = z.object({ plan: z.enum(["one_time", "starter", "pro"]) });

/** Creates a Razorpay order for a plan. The workspace and plan are stored on the order itself. */
export async function POST(req: Request) {
  const { workspace } = await requireUser();
  const rp = razorpay();
  if (!rp) return NextResponse.json({ error: "Payments aren't configured yet (add Razorpay keys)." }, { status: 503 });

  const parsed = body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Bad request" }, { status: 400 });
  const plan = PLANS[parsed.data.plan];

  const order = await rp.orders.create({
    amount: plan.priceInr * 100, // paise
    currency: "INR",
    receipt: `ws_${workspace.id.slice(0, 8)}_${Date.now()}`,
    notes: { workspaceId: workspace.id, plan: parsed.data.plan },
  });

  return NextResponse.json({
    orderId: order.id,
    amount: order.amount,
    currency: order.currency,
    keyId: process.env.RAZORPAY_KEY_ID,
    workspaceName: workspace.name,
  });
}
