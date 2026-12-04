import { PLANS, fmtInr, type PlanKey } from "@/lib/plans";

/** One plan's price and allowances. `action` renders below (e.g. a buy button). */
export default function PlanCard({
  plan,
  highlight = false,
  action,
}: {
  plan: PlanKey;
  highlight?: boolean;
  action?: React.ReactNode;
}) {
  const p = PLANS[plan];
  const custom = plan === "enterprise";
  return (
    <div className={`card flex flex-col ${highlight ? "border-indigo-400 ring-2 ring-indigo-100" : ""}`}>
      <div className="flex items-center justify-between">
        <h3 className="font-semibold">{p.label}</h3>
        {highlight && <span className="badge bg-indigo-50 text-indigo-700">Popular</span>}
      </div>
      <p className="mt-1 text-sm text-slate-500">{p.blurb}</p>
      <p className="mt-4 text-2xl font-bold">
        {custom ? "Custom" : fmtInr(p.priceInr)}
        {!custom && <span className="text-sm font-normal text-slate-500">{p.interval === "month" ? " / month" : " one-time"}</span>}
      </p>
      {!custom && <p className="text-xs text-slate-500">+ 18% GST</p>}
      <ul className="mb-5 mt-4 flex-1 space-y-1.5 text-sm text-slate-700">
        {custom ? (
          <>
            <li>Large audiences and multi-day events</li>
            <li>Custom limits and invoicing</li>
            <li>Unlimited team, longer replay storage, SSO and dedicated support</li>
            <li>Stream to YouTube, LinkedIn and Facebook at once</li>
          </>
        ) : (
          <>
            <li>
              {p.maxEvents} {p.maxEvents === 1 ? "event" : "events"}
              {p.interval === "month" ? " per month" : ""}
            </li>
            <li>Up to {p.maxAttendeesPerEvent.toLocaleString("en-IN")} attendees per event</li>
            <li>Up to {p.hoursPerEvent} hours per event</li>
            <li>Webinars, panels, keynotes, breakout rooms</li>
            <li>
              {p.teamSeats === 1 ? "1 team member" : `${p.teamSeats} team members`}
              {p.qaModeration ? ", moderated Q&A" : ", Q&A with upvoting"}
            </li>
            <li>
              {p.replayMonths > 0
                ? `Recordings and replays kept ${p.replayMonths} ${p.replayMonths === 1 ? "month" : "months"}`
                : "Recordings and replays: add-on (get a quote)"}
            </li>
            <li>
              {p.streamTargets > 0
                ? `Also stream to ${p.streamTargets === 1 ? "1 platform" : `${p.streamTargets} platforms`} (YouTube, LinkedIn, Facebook)`
                : "Streaming to YouTube or LinkedIn: add-on (get a quote)"}
            </li>
          </>
        )}
      </ul>
      {action}
    </div>
  );
}
