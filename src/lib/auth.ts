import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { SignJWT, jwtVerify } from "jose";
import { and, asc, eq } from "drizzle-orm";
import { can, type Capability } from "@/lib/permissions";
import { db, memberships, users, workspaces } from "@/db";

const COOKIE = "es_session";

function secret() {
  const s = process.env.SESSION_SECRET;
  if (!s || s.length < 32) {
    if (process.env.NODE_ENV === "production") throw new Error("SESSION_SECRET must be at least 32 characters");
    return new TextEncoder().encode("dev-only-secret-change-me-dev-only-secret");
  }
  return new TextEncoder().encode(s);
}

export async function createSession(userId: string) {
  const token = await new SignJWT({ sub: userId })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("30d")
    .sign(secret());
  (await cookies()).set(COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 30,
  });
}

export async function destroySession() {
  (await cookies()).delete(COOKIE);
}

export async function getUserId(): Promise<string | null> {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secret());
    return typeof payload.sub === "string" ? payload.sub : null;
  } catch {
    return null;
  }
}

const WS_COOKIE = "es_ws";

/** Remembers which workspace the user is working in (for people in more than one team). */
export async function setActiveWorkspace(workspaceId: string) {
  (await cookies()).set(WS_COOKIE, workspaceId, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
  });
}

/**
 * Current user, their active workspace and their role in it, plus all their workspaces.
 * Redirects to /login if signed out.
 */
export async function requireUser() {
  const userId = await getUserId();
  if (!userId) redirect("/login");
  const rows = await db
    .select({ user: users, workspace: workspaces, role: memberships.role })
    .from(users)
    .innerJoin(memberships, eq(memberships.userId, users.id))
    .innerJoin(workspaces, eq(workspaces.id, memberships.workspaceId))
    .where(eq(users.id, userId))
    .orderBy(asc(memberships.createdAt));
  if (!rows[0]) redirect("/login");
  const wanted = (await cookies()).get(WS_COOKIE)?.value;
  const active = rows.find((r) => r.workspace.id === wanted) ?? rows[0];
  return {
    ...active,
    workspaces: rows.map((r) => ({ id: r.workspace.id, name: r.workspace.name, role: r.role })),
  };
}

/** Like requireUser, but redirects to the dashboard unless the user's role allows `cap`. */
export async function requireCan(cap: Capability) {
  const ctx = await requireUser();
  if (!can(ctx.role, cap)) redirect("/dashboard?error=Your+role+doesn't+allow+that.+Ask+the+workspace+owner.");
  return ctx;
}

/** Throws unless the user belongs to the workspace (and, if given, their role allows `cap`). Returns the role. */
export async function assertMember(userId: string, workspaceId: string, cap?: Capability) {
  const m = await db
    .select({ role: memberships.role })
    .from(memberships)
    .where(and(eq(memberships.userId, userId), eq(memberships.workspaceId, workspaceId)))
    .limit(1);
  if (!m[0]) throw new Error("Forbidden");
  if (cap && !can(m[0].role, cap)) throw new Error("Forbidden");
  return m[0].role;
}
