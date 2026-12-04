import Link from "next/link";
import { desc } from "drizzle-orm";
import { db, quoteRequests } from "@/db";
import { requireAdmin } from "@/lib/admin";
import { breakdown, costPerAttendeeHour, INR_PER_USD, quote, type Billing } from "@/lib/pricing";
import { ANNUAL_MONTHS_CHARGED, PLANS, fmtInr } from "@/lib/plans";
import { adminSaveQuote, adminSetQuoteStatus } from "@/app/actions";

export const dynamic = "force-dynamic";

type SP = {
  stream?: string;
  billing?: string;
  events?: string;
  attendees?: string;
  hours?: string;
  discount?: string;
  price?: string;
  rec?: string;
  replay?: string;
  error?: string;
  saved?: string;
};

const pct = (x: number) => `${Math.round(x * 100)}%`;

/** Admin quote tool: the public formula plus internal costs, margins and manual adjustments. */
export default async function AdminQuotes({ searchParams }: { searchParams: Promise<SP> }) {
  await requireAdmin();
  const sp = await searchParams;

  const billing = (["monthly", "annual", "one_time"].includes(sp.billing ?? "") ? sp.billing : "monthly") as Billing;
  const events = Math.max(1, Number(sp.events) || 4);
  const attendees = Math.max(1, Number(sp.attendees) || 200);
  const hours = Math.max(0.5, Number(sp.hours) || 1.5);
  const discount = Math.min(50, Math.max(0, Number(sp.discount) || 0));
  const recordingMonths = Math.min(36, Math.max(0, Number(sp.rec) || 0));
  const replayPercent = Math.min(100, Math.max(0, Number(sp.replay) || 20));
  const streamPlatforms = Math.min(6, Math.max(0, Number(sp.stream) || 0));
  const input = { billing, events, attendees, hours, recordingMonths, replayPercent, streamPlatforms };

  const auto = quote(input);
  // Monthly-equivalent price used for margin maths.
  const autoMonthly =
    auto.kind === "price" ? (auto.period === "year" ? auto.amount / ANNUAL_MONTHS_CHARGED : auto.amount) : null;
  const override = Number(sp.price) || 0;
  const chosenMonthly = override > 0 ? override : autoMonthly != null ? Math.round(autoMonthly * (1 - discount / 100)) : 0;
  const b = breakdown(input, chosenMonthly);
  const chosenCustomerPrice = billing === "annual" ? chosenMonthly * ANNUAL_MONTHS_CHARGED : chosenMonthly;
  const costs = costPerAttendeeHour();
  const safeLivekit = b.full.livekitMargin >= 0.55;
  const safeMux = b.full.muxMargin >= 0.55;

  const quotes = await db.select().from(quoteRequests).orderBy(desc(quoteRequests.createdAt)).limit(200);

  return (
    <div className="mx-auto max-w-7xl px-6 py-8">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Quotes</h1>
        <div className="flex gap-4 text-sm">
          <Link href="/admin" className="text-indigo-600">← Workspaces</Link>
          <Link href="/pricing#quote" className="text-indigo-600" target="_blank">Public quote form ↗</Link>
        </div>
      </div>
      {sp.error && <p className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">{sp.error}</p>}
      {sp.saved && <p className="mt-4 rounded-lg bg-green-50 p-3 text-sm text-green-700">Quote saved.</p>}

      <div className="mt-6 grid gap-6 lg:grid-cols-5">
        {/* Calculator */}
        <form method="get" className="card space-y-3 lg:col-span-2">
          <h2 className="font-semibold">Calculator</h2>
          <label className="block text-sm">Billing
            <select name="billing" defaultValue={billing} className="input mt-1">
              <option value="monthly">Monthly</option>
              <option value="annual">Annual (pays {ANNUAL_MONTHS_CHARGED} months)</option>
              <option value="one_time">One-time event(s)</option>
            </select>
          </label>
          <div className="grid grid-cols-3 gap-2">
            <label className="block text-sm">{billing === "one_time" ? "Events" : "Events / month"}
              <input name="events" type="number" min={1} defaultValue={events} className="input mt-1" />
            </label>
            <label className="block text-sm">Attendees
              <input name="attendees" type="number" min={1} defaultValue={attendees} className="input mt-1" />
            </label>
            <label className="block text-sm">Hours
              <input name="hours" type="number" min={0.5} step={0.5} defaultValue={hours} className="input mt-1" />
            </label>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <label className="block text-sm">Recordings kept (months, 0 = none)
              <input name="rec" type="number" min={0} max={36} defaultValue={recordingMonths} className="input mt-1" />
            </label>
            <label className="block text-sm">Replay viewers (% of attendees)
              <input name="replay" type="number" min={0} max={100} step={5} defaultValue={replayPercent} className="input mt-1" />
            </label>
            <label className="block text-sm">Also stream to (platforms)
              <input name="stream" type="number" min={0} max={6} defaultValue={streamPlatforms} className="input mt-1" />
            </label>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <label className="block text-sm">Discount %
              <input name="discount" type="number" min={0} max={50} defaultValue={discount} className="input mt-1" />
            </label>
            <label className="block text-sm">Or set {billing === "one_time" ? "price" : "monthly price"} (₹)
              <input name="price" type="number" min={0} defaultValue={override || ""} placeholder="auto" className="input mt-1" />
            </label>
          </div>
          <button className="btn-primary w-full">Calculate</button>
          <p className="text-xs text-slate-500">
            Costs at ₹{INR_PER_USD}/USD: LiveKit ₹{costs.livekit.toFixed(2)} and Mux ₹{costs.mux.toFixed(2)} per
            attendee-hour; broadcasting ₹{costs.broadcastPerHour.toFixed(0)} per hour (LiveKit export + Mux input);
            storage ₹{costs.storagePerHourMonth.toFixed(1)} per recorded hour per month; replays ₹
            {costs.replayPerViewerHour.toFixed(1)} per viewer-hour. Customer add-ons: recording ₹300 per recorded hour (1
            month storage included), ₹50 per recorded hour per extra month, ₹15 per replay viewer-hour above 20%.
          </p>
        </form>

        {/* Result */}
        <div className="card space-y-4 lg:col-span-3">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="font-semibold">Result</h2>
            <span className="text-sm text-slate-500">
              {b.attendeeHours.toLocaleString("en-IN")} attendee-hours {billing === "one_time" ? "in total" : "per month"}
            </span>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="rounded-lg bg-slate-50 p-3">
              <p className="text-xs text-slate-500">Public formula would show</p>
              <p className="text-xl font-bold">
                {auto.kind === "price" ? `${fmtInr(auto.amount)} ${auto.period === "month" ? "/ month" : auto.period === "year" ? "/ year" : "one-time"}` : "Manual quote"}
              </p>
              <p className="text-xs text-slate-500">
                {auto.kind === "price" ? (auto.plan ? `= ${PLANS[auto.plan].label} plan` : "custom price") : `Reason: ${auto.reason}`}
              </p>
            </div>
            <div className="rounded-lg bg-indigo-50 p-3">
              <p className="text-xs text-indigo-700">Your quote{discount ? ` (−${discount}%)` : override ? " (manual)" : ""}</p>
              <p className="text-xl font-bold text-indigo-900">
                {chosenMonthly ? `${fmtInr(chosenCustomerPrice)} ${billing === "monthly" ? "/ month" : billing === "annual" ? "/ year" : "one-time"}` : "Set a price"}
              </p>
              <p className="text-xs text-indigo-700">
                {chosenMonthly ? `₹${b.perAttendeeHourPrice.toFixed(1)} per attendee-hour · + 18% GST` : "Enter a price to see margins"}
              </p>
            </div>
          </div>

          {chosenMonthly > 0 && (
            <table className="w-full text-sm">
              <thead className="text-left text-slate-500">
                <tr><th className="py-1">{billing === "one_time" ? "Per event pass" : "Per month"}</th><th>LiveKit (now)</th><th>Mux broadcast</th></tr>
              </thead>
              <tbody>
                <tr className="border-t border-slate-100"><td className="py-1">Live viewing, full attendance</td><td>{fmtInr(b.full.livekitCost)}</td><td>{fmtInr(b.attendeeHours * costs.mux)}</td></tr>
                <tr className="border-t border-slate-100"><td className="py-1">Broadcasting ({events * hours} h)</td><td>—</td><td>{fmtInr(events * hours * costs.broadcastPerHour)}</td></tr>
                <tr className="border-t border-slate-100"><td className="py-1">Recording storage{b.needsRecording ? ` (${recordingMonths} mo, steady state)` : ""}</td><td>—</td><td>{fmtInr(b.storageCost)}</td></tr>
                <tr className="border-t border-slate-100"><td className="py-1">Replay viewing ({b.addOns.replayPct}%)</td><td>—</td><td>{fmtInr(b.full.replayCost)}</td></tr>
                <tr className="border-t border-slate-100"><td className="py-1">Streaming to {streamPlatforms} other platform(s)</td><td>{fmtInr(b.simulcastCost + (streamPlatforms ? events * hours * costs.broadcastPerHour : 0))}</td><td>{fmtInr(b.simulcastCost)}</td></tr>
                <tr className="border-t border-slate-100"><td className="py-1">Total video cost</td><td>{fmtInr(b.full.livekitCost)}</td><td>{fmtInr(b.full.muxCost)}</td></tr>
                <tr className="border-t border-slate-100"><td className="py-1">Payment fee</td><td>{fmtInr(b.paymentFee)}</td><td>{fmtInr(b.paymentFee)}</td></tr>
                <tr className="border-t border-slate-100 font-medium">
                  <td className="py-1">Margin, full attendance</td>
                  <td className={safeLivekit ? "text-green-700" : "text-red-700"}>{pct(b.full.livekitMargin)}</td>
                  <td className={safeMux ? "text-green-700" : "text-red-700"}>{pct(b.full.muxMargin)}</td>
                </tr>
                <tr className="border-t border-slate-100"><td className="py-1">Margin, typical attendance</td><td>{pct(b.typical.livekitMargin)}</td><td>{pct(b.typical.muxMargin)}</td></tr>
              </tbody>
            </table>
          )}

          {b.addOns.total > 0 && (
            <p className="text-xs text-slate-500">
              Add-ons in the public price: recording {fmtInr(b.addOns.recording)}, extra storage {fmtInr(b.addOns.storage)}, extra
              replay viewing {fmtInr(b.addOns.replay)} {billing === "one_time" ? "(once)" : "per month"}.
            </p>
          )}
          {b.needsRecording && (
            <p className="rounded-lg bg-slate-50 p-3 text-xs text-slate-600">
              Recordings need broadcast mode, so judge this deal on the Mux column.
            </p>
          )}
          {b.needsBroadcast && (
            <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-800">
              Sessions above 1,000 attendees exceed LiveKit Ship&apos;s concurrent limit: they need Mux broadcast (or LiveKit
              Scale). Use the Mux column.
            </p>
          )}
          {chosenMonthly > 0 && !safeLivekit && !b.needsBroadcast && (
            <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700">
              Below 55% margin at full attendance on LiveKit. Fine if attendance is typical, risky if every attendee stays.
            </p>
          )}

          {chosenMonthly > 0 && (
            <details className="rounded-lg border border-slate-200 p-3">
              <summary className="cursor-pointer text-sm font-medium">Save this quote for a customer</summary>
              <form action={adminSaveQuote} className="mt-3 grid gap-2 sm:grid-cols-2">
                <input type="hidden" name="billing" value={billing} />
                <input type="hidden" name="events" value={events} />
                <input type="hidden" name="attendees" value={attendees} />
                <input type="hidden" name="hours" value={hours} />
                <input type="hidden" name="recordingMonths" value={recordingMonths} />
                <input type="hidden" name="replayPercent" value={replayPercent} />
                <input type="hidden" name="streamPlatforms" value={streamPlatforms} />
                <input type="hidden" name="price" value={chosenCustomerPrice} />
                <input name="name" placeholder="Contact name" className="input" required />
                <input name="company" placeholder="Organization" className="input" required />
                <input name="email" type="email" placeholder="Email" className="input" required />
                <input name="phone" placeholder="Phone / WhatsApp" className="input" />
                <input name="notes" placeholder="Notes (e.g. agreed on WhatsApp, 12 Dec)" className="input sm:col-span-2" />
                <button className="btn-secondary sm:col-span-2">Save quote ({fmtInr(chosenCustomerPrice)})</button>
              </form>
            </details>
          )}
        </div>
      </div>

      {/* Requests */}
      <h2 className="mt-10 text-lg font-semibold">Quote requests ({quotes.length})</h2>
      <div className="card mt-3 overflow-x-auto p-0">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
            <tr><th className="p-3">When</th><th className="p-3">Contact</th><th className="p-3">Usage</th><th className="p-3">Quoted</th><th className="p-3">Status</th><th className="p-3" /></tr>
          </thead>
          <tbody>
            {quotes.length === 0 && <tr><td colSpan={6} className="p-3 text-slate-500">No quote requests yet.</td></tr>}
            {quotes.map((q) => {
              const h = q.hoursPerEvent / 10;
              const reopen = `/admin/quotes?billing=${q.billing}&events=${q.eventsPerMonth}&attendees=${q.attendeesPerEvent}&hours=${h}&rec=${q.recordingMonths}&replay=${q.replayPercent}&stream=${q.streamPlatforms}`;
              return (
                <tr key={q.id} className="border-b border-slate-100 align-top">
                  <td className="p-3 whitespace-nowrap">
                    {q.createdAt.toLocaleDateString("en-IN", { day: "numeric", month: "short" })}
                    <div className="text-xs text-slate-400">{q.source}</div>
                  </td>
                  <td className="p-3">
                    <div className="font-medium">{q.name} · {q.company}</div>
                    <div className="text-xs text-slate-500"><a href={`mailto:${q.email}`} className="text-indigo-600">{q.email}</a>{q.phone && ` · ${q.phone}`}</div>
                    {q.notes && <div className="mt-1 text-xs text-slate-600">{q.notes}</div>}
                  </td>
                  <td className="p-3 whitespace-nowrap">
                    {q.eventsPerMonth} × {q.attendeesPerEvent.toLocaleString("en-IN")} × {h}h
                    <div className="text-xs text-slate-500">
                      {q.billing.replace("_", "-")} · {q.recordingMonths ? `rec ${q.recordingMonths} mo, replay ${q.replayPercent}%` : "no recordings"}
                      {q.streamPlatforms > 0 && ` · +${q.streamPlatforms} platform(s)`}
                    </div>
                  </td>
                  <td className="p-3 whitespace-nowrap">{q.quotedInr != null ? fmtInr(q.quotedInr) : <span className="text-amber-700">Manual</span>}</td>
                  <td className="p-3">
                    <div className="flex flex-wrap gap-1">
                      {(["new", "contacted", "won", "lost"] as const).map((s) => (
                        <form key={s} action={adminSetQuoteStatus.bind(null, q.id, s)}>
                          <button className={`rounded-full px-2 py-0.5 text-xs ${q.status === s ? "bg-indigo-600 text-white" : "bg-slate-100 text-slate-600 hover:bg-slate-200"}`}>{s}</button>
                        </form>
                      ))}
                    </div>
                  </td>
                  <td className="p-3"><Link href={reopen} className="text-xs text-indigo-600">Open in calculator</Link></td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
