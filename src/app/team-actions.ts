"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import bcrypt from "bcryptjs";
import { and, count, eq, gt, isNull } from "drizzle-orm";
import { z } from "zod";
import { db, invitations, memberships, users, workspaces } from "@/db";
import { createSession, getUserId, requireCan, setActiveWorkspace } from "@/lib/auth";
import { INVITABLE_ROLES, ROLE_LABELS, type Role } from "@/lib/permissions";
import { sendEmail } from "@/lib/email";
import { appUrl, token } from "@/lib/util";

const INVITE_DAYS = 7;

function esc(s: string) {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}

/** Members plus unexpired pending invitations: what counts against the seat limit. */
export async function seatsUsed(workspaceId: string) {
  const [{ m }] = await db.select({ m: count() }).from(memberships).where(eq(memberships.workspaceId, workspaceId));
  const [{ i }] = await db
    .select({ i: count() })
    .from(invitations)
    .where(and(eq(invitations.workspaceId, workspaceId), isNull(invitations.acceptedAt), gt(invitations.expiresAt, new Date())));
  return m + i;
}

const inviteSchema = z.object({
  email: z.email().transform((e) => e.toLowerCase().trim()),
  role: z.enum(INVITABLE_ROLES),
});

export async function inviteMember(formData: FormData) {
  const { user, workspace } = await requireCan("invite");
  const parsed = inviteSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) redirect("/dashboard/team?error=Enter+a+valid+email+and+choose+a+role");
  const { email, role } = parsed.data;

  const existing = await db
    .select({ id: memberships.id })
    .from(memberships)
    .innerJoin(users, eq(users.id, memberships.userId))
    .where(and(eq(memberships.workspaceId, workspace.id), eq(users.email, email)))
    .limit(1);
  if (existing[0]) redirect("/dashboard/team?error=That+person+is+already+in+your+team");

  // Re-inviting the same email replaces the old invitation.
  await db
    .delete(invitations)
    .where(and(eq(invitations.workspaceId, workspace.id), eq(invitations.email, email), isNull(invitations.acceptedAt)));

  if ((await seatsUsed(workspace.id)) >= workspace.maxSeats) {
    redirect(`/dashboard/team?error=${encodeURIComponent(`Your plan includes ${workspace.maxSeats} team seat(s). Upgrade for more.`)}`);
  }

  const t = token();
  await db.insert(invitations).values({
    workspaceId: workspace.id,
    email,
    role,
    token: t,
    invitedBy: user.name,
    expiresAt: new Date(Date.now() + INVITE_DAYS * 86400_000),
  });

  const link = `${appUrl()}/invite/${t}`;
  await sendEmail(
    email,
    `${user.name} invited you to ${workspace.name} on EventsNxt`,
    `<p>${esc(user.name)} has invited you to join <strong>${esc(workspace.name)}</strong> on EventsNxt as <strong>${ROLE_LABELS[role as Role]}</strong>.</p>
<p><a href="${link}">Accept the invitation</a> (valid for ${INVITE_DAYS} days)</p>
<p style="color:#64748b;font-size:13px">If you weren't expecting this, you can ignore this email.</p>`,
    { fromName: workspace.name, replyTo: user.email },
  );
  revalidatePath("/dashboard/team");
  redirect(`/dashboard/team?invited=${encodeURIComponent(email)}`);
}

export async function revokeInvite(inviteId: string) {
  const { workspace } = await requireCan("invite");
  await db.delete(invitations).where(and(eq(invitations.id, inviteId), eq(invitations.workspaceId, workspace.id)));
  revalidatePath("/dashboard/team");
}

export async function changeRole(membershipId: string, formData: FormData) {
  const { workspace } = await requireCan("manage_team");
  const role = z.enum(INVITABLE_ROLES).safeParse(formData.get("role"));
  if (!role.success) redirect("/dashboard/team?error=Choose+a+role");
  const [m] = await db.select().from(memberships).where(and(eq(memberships.id, membershipId), eq(memberships.workspaceId, workspace.id))).limit(1);
  if (!m || m.role === "owner") redirect("/dashboard/team?error=The+owner's+role+can't+be+changed");
  await db.update(memberships).set({ role: role.data }).where(eq(memberships.id, membershipId));
  revalidatePath("/dashboard/team");
  redirect("/dashboard/team?saved=1");
}

export async function removeMember(membershipId: string) {
  const { workspace } = await requireCan("manage_team");
  const [m] = await db.select().from(memberships).where(and(eq(memberships.id, membershipId), eq(memberships.workspaceId, workspace.id))).limit(1);
  if (!m || m.role === "owner") redirect("/dashboard/team?error=The+owner+can't+be+removed");
  await db.delete(memberships).where(eq(memberships.id, membershipId));
  revalidatePath("/dashboard/team");
}

/* ---------- Accepting an invitation ---------- */

async function validInvite(t: string) {
  const [inv] = await db
    .select({ invite: invitations, workspace: workspaces })
    .from(invitations)
    .innerJoin(workspaces, eq(workspaces.id, invitations.workspaceId))
    .where(eq(invitations.token, t))
    .limit(1);
  if (!inv || inv.invite.acceptedAt || inv.invite.expiresAt < new Date()) return null;
  return inv;
}

async function join(userId: string, inv: NonNullable<Awaited<ReturnType<typeof validInvite>>>) {
  const already = await db
    .select({ id: memberships.id })
    .from(memberships)
    .where(and(eq(memberships.userId, userId), eq(memberships.workspaceId, inv.workspace.id)))
    .limit(1);
  if (!already[0]) await db.insert(memberships).values({ userId, workspaceId: inv.workspace.id, role: inv.invite.role });
  await db.update(invitations).set({ acceptedAt: new Date() }).where(eq(invitations.id, inv.invite.id));
  await setActiveWorkspace(inv.workspace.id);
}

/** Signed-in user accepts (their email must match the invitation). */
export async function acceptInvite(t: string) {
  const inv = await validInvite(t);
  if (!inv) redirect(`/invite/${t}`);
  const userId = await getUserId();
  if (!userId) redirect(`/login?next=${encodeURIComponent(`/invite/${t}`)}`);
  const [u] = await db.select().from(users).where(eq(users.id, userId)).limit(1);
  if (!u || u.email !== inv.invite.email) redirect(`/invite/${t}?error=wrong-account`);
  await join(u.id, inv);
  redirect("/dashboard?joined=1");
}

const newAccountSchema = z.object({ name: z.string().trim().min(2).max(80), password: z.string().min(8) });

/** New person: create an account (no workspace of their own) and join the team. */
export async function signupAndAccept(t: string, formData: FormData) {
  const inv = await validInvite(t);
  if (!inv) redirect(`/invite/${t}`);
  const parsed = newAccountSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) redirect(`/invite/${t}?error=Enter+your+name+and+a+password+of+8%2B+characters`);
  const existing = await db.select({ id: users.id }).from(users).where(eq(users.email, inv.invite.email)).limit(1);
  if (existing[0]) redirect(`/login?next=${encodeURIComponent(`/invite/${t}`)}`);
  const [u] = await db
    .insert(users)
    .values({ name: parsed.data.name, email: inv.invite.email, passwordHash: await bcrypt.hash(parsed.data.password, 10) })
    .returning({ id: users.id });
  await createSession(u.id);
  await join(u.id, inv);
  redirect("/dashboard?joined=1");
}
