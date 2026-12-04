import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db, events, sessions } from "@/db";
import { assertMember, getUserId } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { moderationOn, moderationQueue } from "@/lib/qa";

/** Moderation console data: every question and help request, with real names. */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const userId = await getUserId();
  if (!userId) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const [row] = await db
    .select({ workspaceId: events.workspaceId })
    .from(sessions)
    .innerJoin(events, eq(events.id, sessions.eventId))
    .where(eq(sessions.id, id))
    .limit(1);
  if (!row) return NextResponse.json({ error: "Not found" }, { status: 404 });
  let role: string;
  try {
    role = await assertMember(userId, row.workspaceId, "view");
  } catch {
    return NextResponse.json({ error: "Not allowed" }, { status: 403 });
  }
  const canModerate = can(role, "moderate");
  const canHelp = can(role, "helpdesk");
  if (!canModerate && !canHelp) return NextResponse.json({ error: "Not allowed" }, { status: 403 });
  const [rows, mod] = await Promise.all([moderationQueue(id), moderationOn(id)]);
  const items = rows.filter((q) => (q.kind === "help" ? canHelp : canModerate));
  return NextResponse.json({ items, moderated: mod?.moderated ?? false, canModerate, canHelp }, { headers: { "Cache-Control": "no-store" } });
}
