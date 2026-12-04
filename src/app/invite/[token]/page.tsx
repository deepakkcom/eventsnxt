import Link from "next/link";
import { eq } from "drizzle-orm";
import { db, invitations, users, workspaces } from "@/db";
import { getUserId } from "@/lib/auth";
import { ROLE_HELP, ROLE_LABELS, type Role } from "@/lib/permissions";
import { acceptInvite, signupAndAccept } from "@/app/team-actions";
import { logout } from "@/app/actions";
import SubmitButton from "@/components/SubmitButton";

export default async function InvitePage({
  params,
  searchParams,
}: {
  params: Promise<{ token: string }>;
  searchParams: Promise<{ error?: string }>;
}) {
  const { token } = await params;
  const { error } = await searchParams;
  const [row] = await db
    .select({ invite: invitations, workspace: workspaces })
    .from(invitations)
    .innerJoin(workspaces, eq(workspaces.id, invitations.workspaceId))
    .where(eq(invitations.token, token))
    .limit(1);

  const valid = row && !row.invite.acceptedAt && row.invite.expiresAt > new Date();
  if (!valid) {
    return (
      <main className="mx-auto max-w-md px-6 py-20 text-center">
        <div className="card">
          <h1 className="text-xl font-bold">This invitation isn&apos;t valid</h1>
          <p className="mt-2 text-slate-600">It may have expired, been used already, or been revoked. Ask for a new one.</p>
          <Link href="/login" className="btn-primary mt-6">Log in</Link>
        </div>
      </main>
    );
  }

  const { invite, workspace } = row;
  const role = invite.role as Exclude<Role, "owner">;
  const userId = await getUserId();
  const me = userId ? (await db.select().from(users).where(eq(users.id, userId)).limit(1))[0] : null;
  const [existing] = await db.select({ id: users.id }).from(users).where(eq(users.email, invite.email)).limit(1);

  return (
    <main className="mx-auto max-w-md px-6 py-16">
      <div className="card space-y-4">
        <p className="text-sm text-slate-500">{invite.invitedBy} invited you to</p>
        <h1 className="text-2xl font-bold">{workspace.name}</h1>
        <p className="text-sm">
          as <strong>{ROLE_LABELS[role]}</strong>: <span className="text-slate-600">{ROLE_HELP[role]}</span>
        </p>
        {error && (
          <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700">
            {error === "wrong-account" ? `This invitation is for ${invite.email}. Log out and log in with that email.` : error}
          </p>
        )}

        {me ? (
          me.email === invite.email ? (
            <form action={acceptInvite.bind(null, token)}>
              <SubmitButton pendingText="Joining…">Accept and join</SubmitButton>
            </form>
          ) : (
            <div className="space-y-3 text-sm">
              <p>You&apos;re logged in as {me.email}, but this invitation is for <strong>{invite.email}</strong>.</p>
              <form action={logout}><button className="btn-secondary w-full">Log out</button></form>
            </div>
          )
        ) : existing ? (
          <Link href={`/login?next=${encodeURIComponent(`/invite/${token}`)}`} className="btn-primary w-full">
            Log in as {invite.email} to accept
          </Link>
        ) : (
          <form action={signupAndAccept.bind(null, token)} className="space-y-3 border-t border-slate-100 pt-4">
            <p className="text-sm text-slate-600">Create your account for <strong>{invite.email}</strong>:</p>
            <div><label className="label">Your name</label><input name="name" className="input" required /></div>
            <div><label className="label">Choose a password</label><input name="password" type="password" minLength={8} className="input" required /></div>
            <SubmitButton pendingText="Joining…">Create account and join</SubmitButton>
          </form>
        )}
      </div>
    </main>
  );
}
