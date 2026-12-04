import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db, events, sessions } from "@/db";
import { assertMember, getUserId } from "@/lib/auth";
import { pollsForTeam } from "@/lib/polls";

/** All polls with full results for the team's console. */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const userId = await getUserId();
  if (!userId) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const [row] = await db.select({ workspaceId: events.workspaceId }).from(sessions).innerJoin(events, eq(events.id, sessions.eventId)).where(eq(sessions.id, id)).limit(1);
  if (!row) return NextResponse.json({ error: "Not found" }, { status: 404 });
  try {
    await assertMember(userId, row.workspaceId, "moderate");
  } catch {
    return NextResponse.json({ error: "Not allowed" }, { status: 403 });
  }
  return NextResponse.json(await pollsForTeam(id), { headers: { "Cache-Control": "no-store" } });
}
