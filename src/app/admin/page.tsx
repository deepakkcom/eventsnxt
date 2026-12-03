import Link from "next/link";
import { desc, sql } from "drizzle-orm";
import { db, workspaces } from "@/db";
import { requireAdmin } from "@/lib/admin";
import { PLANS, type PlanKey } from "@/lib/plans";
import { adminSetPlan } from "@/app/actions";

export const dynamic = "force-dynamic";

/** Platform admin: every customer workspace, its usage, and manual plan changes. */
export default async function AdminPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; saved?: string }>;
}) {
  await requireAdmin();
  const { error, saved } = await searchParams;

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

  const totals = rows.reduce(
    (t, r) => ({ events: t.events + r.eventCount, regs: t.regs + r.regCount, attended: t.attended + r.attendedCount }),
    { events: 0, regs: 0, attended: 0 },
  );

  return (
    <div className="mx-auto max-w-7xl px-6 py-8">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Platform admin</h1>
        <Link href="/dashboard" className="text-sm text-indigo-600">← My dashboard</Link>
      </div>
      <p className="mt-1 text-sm text-slate-600">
        {rows.length} workspaces · {totals.events} events · {totals.regs} registrations · {totals.attended} attended.
        Admin accounts can create unlimited events in their own workspace.
      </p>
      {error && <p className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
      {saved && <p className="mt-4 rounded-lg bg-green-50 p-3 text-sm text-green-700">Plan updated.</p>}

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
                <td className="p-3 whitespace-nowrap">{ws.createdAt.toLocaleDateString("en-IN")}</td>
                <td className="p-3">
                  <form action={adminSetPlan} className="flex flex-wrap items-end gap-2">
                    <input type="hidden" name="workspaceId" value={ws.id} />
                    <label className="text-xs text-slate-500">Plan
                      <select name="plan" defaultValue={ws.plan} className="input mt-0.5 w-32 py-1">
                        {(Object.keys(PLANS) as PlanKey[]).map((k) => <option key={k} value={k}>{PLANS[k].label}</option>)}
                      </select>
                    </label>
                    <label className="text-xs text-slate-500">Events
                      <input name="maxEvents" type="number" min={0} defaultValue={ws.maxEvents} className="input mt-0.5 w-20 py-1" />
                    </label>
                    <label className="text-xs text-slate-500">Attendees/event
                      <input name="maxAttendeesPerEvent" type="number" min={0} defaultValue={ws.maxAttendeesPerEvent} className="input mt-0.5 w-24 py-1" />
                    </label>
                    <label className="text-xs text-slate-500">Months
                      <input name="months" type="number" min={0} max={36} defaultValue={0} className="input mt-0.5 w-16 py-1" />
                    </label>
                    <button className="btn-secondary py-1">Save</button>
                    <span className="w-full text-xs text-slate-400">
                      {ws.planRenewsAt ? `Renews/expires ${ws.planRenewsAt.toLocaleDateString("en-IN")}` : "No expiry set"} · Months = 0 means no expiry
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
