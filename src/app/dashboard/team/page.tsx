import { and, asc, eq, gt, isNull } from "drizzle-orm";
import { db, invitations, memberships, users } from "@/db";
import { requireCan } from "@/lib/auth";
import { can, INVITABLE_ROLES, ROLE_HELP, ROLE_LABELS, type Role } from "@/lib/permissions";
import { appUrl } from "@/lib/util";
import { changeRole, inviteMember, removeMember, revokeInvite } from "@/app/team-actions";
import SubmitButton from "@/components/SubmitButton";

export default async function TeamPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; invited?: string; saved?: string }>;
}) {
  const { error, invited, saved } = await searchParams;
  const { workspace, role, user } = await requireCan("view");
  const canInvite = can(role, "invite");
  const canManage = can(role, "manage_team");

  const members = await db
    .select({ id: memberships.id, role: memberships.role, name: users.name, email: users.email, userId: users.id })
    .from(memberships)
    .innerJoin(users, eq(users.id, memberships.userId))
    .where(eq(memberships.workspaceId, workspace.id))
    .orderBy(asc(memberships.createdAt));
  const pending = await db
    .select()
    .from(invitations)
    .where(and(eq(invitations.workspaceId, workspace.id), isNull(invitations.acceptedAt), gt(invitations.expiresAt, new Date())))
    .orderBy(asc(invitations.createdAt));
  const used = members.length + pending.length;
  const full = used >= workspace.maxSeats;

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-bold">Team</h1>
        <p className="mt-1 text-sm text-slate-600">
          {used} of {workspace.maxSeats} seats used (pending invitations count).{" "}
          {full && canManage && <a href="/dashboard/billing" className="text-indigo-600">Upgrade for more seats</a>}
        </p>
      </div>
      {error && <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
      {invited && <p className="rounded-lg bg-green-50 p-3 text-sm text-green-700">Invitation sent to {invited}.</p>}
      {saved && <p className="rounded-lg bg-green-50 p-3 text-sm text-green-700">Role updated.</p>}

      <div className="grid gap-6 lg:grid-cols-3">
        <section className="card overflow-x-auto p-0 lg:col-span-2">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
              <tr><th className="p-3">Member</th><th className="p-3">Role</th><th className="p-3" /></tr>
            </thead>
            <tbody>
              {members.map((m) => (
                <tr key={m.id} className="border-b border-slate-100">
                  <td className="p-3">
                    <div className="font-medium">{m.name}{m.userId === user.id && <span className="text-slate-400"> (you)</span>}</div>
                    <div className="text-xs text-slate-500">{m.email}</div>
                  </td>
                  <td className="p-3">
                    {canManage && m.role !== "owner" ? (
                      <form action={changeRole.bind(null, m.id)} className="flex items-center gap-2">
                        <select name="role" defaultValue={m.role} className="input w-36 py-1">
                          {INVITABLE_ROLES.map((r) => <option key={r} value={r}>{ROLE_LABELS[r]}</option>)}
                        </select>
                        <button className="text-xs text-indigo-600">Save</button>
                      </form>
                    ) : (
                      <span className="badge">{ROLE_LABELS[m.role as Role]}</span>
                    )}
                  </td>
                  <td className="p-3 text-right">
                    {canManage && m.role !== "owner" && (
                      <form action={removeMember.bind(null, m.id)}><button className="text-xs text-red-600">Remove</button></form>
                    )}
                  </td>
                </tr>
              ))}
              {pending.map((inv) => (
                <tr key={inv.id} className="border-b border-slate-100 bg-amber-50/40">
                  <td className="p-3">
                    <div className="font-medium">{inv.email}</div>
                    <div className="text-xs text-slate-500">
                      Invited by {inv.invitedBy} · expires {inv.expiresAt.toLocaleDateString("en-IN", { day: "numeric", month: "short" })}
                    </div>
                    {canInvite && (
                      <details className="mt-1 text-xs">
                        <summary className="cursor-pointer text-indigo-600">Copy invitation link</summary>
                        <input readOnly value={`${appUrl()}/invite/${inv.token}`} className="input mt-1 font-mono text-xs" />
                      </details>
                    )}
                  </td>
                  <td className="p-3"><span className="badge">{ROLE_LABELS[inv.role as Role]}</span> <span className="text-xs text-amber-700">pending</span></td>
                  <td className="p-3 text-right">
                    {canInvite && <form action={revokeInvite.bind(null, inv.id)}><button className="text-xs text-red-600">Revoke</button></form>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>

        {canInvite && (
          <section>
            <h2 className="text-lg font-semibold">Invite someone</h2>
            <form action={inviteMember} className="card mt-3 space-y-3">
              <div><label className="label">Email</label><input name="email" type="email" className="input" required disabled={full} /></div>
              <div>
                <label className="label">Role</label>
                <select name="role" defaultValue="moderator" className="input" disabled={full}>
                  {INVITABLE_ROLES.map((r) => <option key={r} value={r}>{ROLE_LABELS[r]}</option>)}
                </select>
              </div>
              {full ? (
                <p className="text-sm text-amber-700">All seats are in use. Remove someone or upgrade your plan.</p>
              ) : (
                <SubmitButton pendingText="Sending…">Send invitation</SubmitButton>
              )}
            </form>
          </section>
        )}
      </div>

      <section className="card">
        <h2 className="font-semibold">What each role can do</h2>
        <dl className="mt-3 grid gap-3 text-sm sm:grid-cols-2">
          <div><dt className="font-medium">Owner</dt><dd className="text-slate-600">Everything, including billing, settings and the team</dd></div>
          {INVITABLE_ROLES.map((r) => (
            <div key={r}><dt className="font-medium">{ROLE_LABELS[r]}</dt><dd className="text-slate-600">{ROLE_HELP[r]}</dd></div>
          ))}
        </dl>
      </section>
    </div>
  );
}
