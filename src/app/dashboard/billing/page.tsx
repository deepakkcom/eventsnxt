import { requireUser } from "@/lib/auth";
import { PLANS } from "@/lib/plans";
import CheckoutButton from "@/components/CheckoutButton";

export default async function Billing() {
  const { workspace } = await requireUser();
  return (
    <div>
      <h1 className="text-2xl font-bold">Billing</h1>
      <p className="mt-1 text-sm text-slate-600">
        Current plan: <strong>{PLANS[workspace.plan].label}</strong> · {workspace.maxEvents} events · up to{" "}
        {workspace.maxAttendeesPerEvent.toLocaleString("en-IN")} attendees each
        {workspace.planRenewsAt && <> · renews/expires {workspace.planRenewsAt.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}</>}
      </p>
      <div className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
        {(["one_time", "starter", "pro"] as const).map((k) => {
          const p = PLANS[k];
          return (
            <div key={k} className="card flex flex-col">
              <h2 className="font-semibold">{p.label}</h2>
              <p className="mt-2 text-2xl font-bold">
                ₹{p.priceInr.toLocaleString("en-IN")}
                {p.interval && <span className="text-sm font-normal text-slate-500"> / {p.interval}</span>}
              </p>
              <ul className="mb-4 mt-3 flex-1 space-y-1 text-sm text-slate-600">
                <li>{p.maxEvents} events</li>
                <li>Up to {p.maxAttendeesPerEvent.toLocaleString("en-IN")} attendees each</li>
              </ul>
              {workspace.plan === k ? <p className="text-sm text-slate-500">Current plan</p> : <CheckoutButton plan={k} label={p.label} />}
            </div>
          );
        })}
        <div className="card">
          <h2 className="font-semibold">Enterprise</h2>
          <p className="mt-2 text-sm text-slate-600">SSO, custom limits, invoicing and support SLA.</p>
          <a href="mailto:sales@example.com" className="btn-secondary mt-4 w-full">Contact sales</a>
        </div>
      </div>
      <p className="mt-6 text-xs text-slate-500">
        Monthly plans are charged per period in this starter version; switch to Razorpay Subscriptions for auto-renewal.
      </p>
    </div>
  );
}
