import Link from "next/link";
import { desc, isNotNull, sql } from "drizzle-orm";
import { db, sessions, workspaces } from "@/db";
import { requireAdmin } from "@/lib/admin";
import { PLANS, type PlanKey } from "@/lib/plans";
import { adminDeleteExpiredRecordings, adminSetPlan } from "@/app/actions";
import AdminPlanFields from "@/components/AdminPlanFields";
import { liveStatus } from "@/lib/live-status";

export const dynamic = "force-dynamic";

/** Platform admin: every customer workspace, its usage, and manual plan changes. */
export default async function AdminPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; saved?: string; cleaned?: string }>;
}) {
  await requireAdmin();
  const { error, saved, cleaned } = await searchParams;
  const [recordings] = await db
    .select({
      active: sql<number>`count(*) filter (where ${sessions.replayUntil} >= now())::int`,
      expired: sql<number>`count(*) filter (where ${sessions.replayUntil} < now())::int`,
    })
    .from(sessions)
    .where(isNotNull(sessions.replayAssetId));

  const rows = await db
    .select({
      ws: workspaces,
      ownerEmail: sql<string | null>`(select u.email from memberships m join users u on u.id = m.user_id
        where m.workspace_id = "workspaces"."id" and m.role = 'owner' limit 1)`,
      eventCount: sql<number>`(select count(*)::int from events e where e.workspace_id = "workspaces"."id")`,
      regCount: sql<number>`(select count(*)::int from registrations r join events e on e.id = r.event_id
        where e.workspace_id = "workspaces"."id")`,
      attendedCount: sql<number>`(select count(*)::int from registrations r join events e on e.id = r.event_id
        where e.workspace_id = "workspaces"."id" and r.attended_at is not null)`,
    })
    .from(workspaces)
    .orderBy(desc(workspaces.createdAt));

  // Default duration when a plan is chosen: monthly plans 1 month, annual 12, single event pass 3, free none.
  const planOptions = (Object.keys(PLANS) as PlanKey[]).map((k) => ({
    key: k,
    label: PLANS[k].label,
    maxEvents: PLANS[k].maxEvents,
    maxAttendeesPerEvent: PLANS[k].maxAttendeesPerEvent,
    months: PLANS[k].interval === "month" ? 1 : PLANS[k].interval === "year" ? 12 : k === "one_time" ? 3 : 0,
    replayMonths: PLANS[k].replayMonths,
    teamSeats: PLANS[k].teamSeats,
    streamTargets: PLANS[k].streamTargets,
  }));

  const totals = rows.reduce(
    (t, r) => ({ events: t.events + r.eventCount, regs: t.regs + r.regCount, attended: t.attended + r.attendedCount }),
    { events: 0, regs: 0, attended: 0 },
  );

  const live = await liveStatus();

  return (
    <div className="mx-auto max-w-7xl px-6 py-8">
      <div
        className={`mb-6 rounded-lg border px-4 py-3 text-sm ${
          live.busy ? "border-red-200 bg-red-50 text-red-900" : "border-emerald-200 bg-emerald-50 text-emerald-900"
        }`}
      >
        {live.busy ? (
          <>
            <strong>Live now:</strong> {live.liveEvents} live {live.liveEvents === 1 ? "event" : "events"}, {live.broadcasts}{" "}
            {live.broadcasts === 1 ? "broadcast" : "broadcasts"}, {live.sessionsNow} {live.sessionsNow === 1 ? "session" : "sessions"} running or
            starting within {live.leadMinutes} minutes. <strong>Deploys are on hold</strong>: new code waits and goes out automatically
            afterwards. For an urgent fix, put <code>[deploy now]</code> in the commit message.
          </>
        ) : (
          <>
            <strong>All quiet:</strong> no live events and nothing starting within {live.leadMinutes} minutes. Safe to deploy.
          </>
        )}
      </div>
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Platform admin</h1>
        <div className="flex gap-4 text-sm">
          <Link href="/admin/quotes" className="font-medium text-indigo-600">Quotes →</Link>
          <Link href="/dashboard" className="text-indigo-600">← My dashboard</Link>
        </div>
      </div>
      <p className="mt-1 text-sm text-slate-600">
        {rows.length} workspaces · {totals.events} events · {totals.regs} registrations · {totals.attended} attended.
        Admin accounts can create unlimited events in their own workspace.
      </p>
      {error && <p className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
      {saved && <p className="mt-4 rounded-lg bg-green-50 p-3 text-sm text-green-700">Plan updated.</p>}
      {cleaned != null && <p className="mt-4 rounded-lg bg-green-50 p-3 text-sm text-green-700">Deleted {cleaned} expired recording(s).</p>}

      <div className="card mt-6 flex flex-wrap items-center justify-between gap-3 text-sm">
        <div>
          <p className="font-medium">Recordings</p>
          <p className="text-slate-600">
            {recordings.active} published replay(s) · {recordings.expired} past their replay period and still stored (costing storage).
          </p>
        </div>
        <form action={adminDeleteExpiredRecordings}>
          <button className="btn-secondary" disabled={recordings.expired === 0}>Delete expired recordings</button>
        </form>
      </div>

      <details className="card mt-6 text-sm">
        <summary className="cursor-pointer font-medium">Plan defaults (from src/lib/plans.ts)</summary>
        <table className="mt-3 w-full text-left">
          <thead className="text-slate-500"><tr><th className="py-1">Plan</th><th>Price</th><th>Events</th><th>Attendees / event</th></tr></thead>
          <tbody>
            {(Object.keys(PLANS) as PlanKey[]).map((k) => (
              <tr key={k}><td className="py-1">{PLANS[k].label} <span className="text-slate-400">({k})</span></td>
                <td>{PLANS[k].priceInr ? `₹${PLANS[k].priceInr.toLocaleString("en-IN")}` : "—"}</td>
                <td>{PLANS[k].maxEvents}</td><td>{PLANS[k].maxAttendeesPerEvent.toLocaleString("en-IN")}</td></tr>
            ))}
          </tbody>
        </table>
      </details>

      <div className="card mt-6 overflow-x-auto p-0">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
            <tr>
              <th className="p-3">Workspace</th><th className="p-3">Owner</th><th className="p-3">Usage</th>
              <th className="p-3">Created</th><th className="p-3">Plan and limits</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(({ ws, ownerEmail, eventCount, regCount, attendedCount }) => (
              <tr key={ws.id} className="border-b border-slate-100 align-top">
                <td className="p-3 font-medium">{ws.name}<div className="text-xs font-normal text-slate-500">{ws.contactEmail}</div></td>
                <td className="p-3">{ownerEmail ?? "—"}</td>
                <td className="p-3 whitespace-nowrap">{eventCount} events<div className="text-xs text-slate-500">{regCount} registered · {attendedCount} attended</div></td>
                <td className="p-3 whitespace-nowrap">{ws.createdAt.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}</td>
                <td className="p-3">
                  <form action={adminSetPlan} className="flex flex-wrap items-end gap-2">
                    <input type="hidden" name="workspaceId" value={ws.id} />
                    <AdminPlanFields
                      plans={planOptions}
                      current={{ plan: ws.plan, maxEvents: ws.maxEvents, maxAttendeesPerEvent: ws.maxAttendeesPerEvent, replayMonths: ws.replayMonths, maxSeats: ws.maxSeats, maxStreamTargets: ws.maxStreamTargets }}
                    />
                    <button className="btn-secondary py-1">Save</button>
                    <span className="w-full text-xs text-slate-400">
                      {ws.planRenewsAt ? `Plan renews/expires ${ws.planRenewsAt.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}` : "No expiry set"} · Plan months = 0 means no expiry
                    </span>
                  </form>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
