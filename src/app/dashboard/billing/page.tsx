import Link from "next/link";
import { requireCan } from "@/lib/auth";
import { BUYABLE_PLANS, PLANS } from "@/lib/plans";
import CheckoutButton from "@/components/CheckoutButton";
import PlanCard from "@/components/PlanCard";

export default async function Billing() {
  const { workspace } = await requireCan("billing");
  return (
    <div>
      <h1 className="text-2xl font-bold">Billing</h1>
      <p className="mt-1 text-sm text-slate-600">
        Current plan: <strong>{PLANS[workspace.plan].label}</strong> · {workspace.maxEvents} events · up to{" "}
        {workspace.maxAttendeesPerEvent.toLocaleString("en-IN")} attendees each
        {workspace.planRenewsAt && (
          <> · renews/expires {workspace.planRenewsAt.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}</>
        )}
      </p>
      <div className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
        {BUYABLE_PLANS.map((k) => (
          <PlanCard
            key={k}
            plan={k}
            highlight={k === "growth"}
            action={
              workspace.plan === k ? (
                <p className="text-sm text-slate-500">Current plan</p>
              ) : (
                <CheckoutButton plan={k} label={PLANS[k].label} />
              )
            }
          />
        ))}
      </div>
      <div className="card mt-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-semibold">Need something different?</h2>
          <p className="text-sm text-slate-600">
            Bigger audiences, longer events, annual billing (2 months free) or Enterprise: get an instant quote.
          </p>
        </div>
        <Link href="/pricing#quote" className="btn-secondary">Get a quote</Link>
      </div>
      <p className="mt-6 text-xs text-slate-500">
        Prices exclude 18% GST. Monthly plans are charged per period in this version; automatic renewal is coming.
      </p>
    </div>
  );
}
