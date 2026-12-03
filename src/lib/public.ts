import "server-only";
import { asc, eq } from "drizzle-orm";
import { db, events, registrations, sessions, workspaces } from "@/db";

export async function getPublicEvent(slug: string) {
  const [row] = await db
    .select({ event: events, workspace: workspaces })
    .from(events)
    .innerJoin(workspaces, eq(workspaces.id, events.workspaceId))
    .where(eq(events.slug, slug))
    .limit(1);
  if (!row || row.event.status === "draft") return null;
  const agenda = await db.select().from(sessions).where(eq(sessions.eventId, row.event.id)).orderBy(asc(sessions.startsAt));
  return { ...row, agenda };
}

/** Finds an approved registration by its secret join token, scoped to an event. */
export async function getAttendee(eventId: string, accessToken: string | undefined) {
  if (!accessToken) return null;
  const [r] = await db.select().from(registrations).where(eq(registrations.accessToken, accessToken)).limit(1);
  if (!r || r.eventId !== eventId || r.status !== "approved") return null;
  return r;
}
