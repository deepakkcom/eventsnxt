import "server-only";
import { eq } from "drizzle-orm";
import { db, events, rooms, sessions } from "@/db";
import { assertMember, getUserId } from "@/lib/auth";
import { verifySpeakerKey, type StageRole } from "@/lib/livekit";
import { getAttendee } from "@/lib/public";

export type StageCredentials = { t?: string; speaker?: string; host?: string };

/**
 * Works out who is joining a session and with what role.
 * Order: organizer (host) > speaker invite link > registered attendee.
 */
export async function resolveStageAccess(sessionId: string, creds: StageCredentials) {
  const [row] = await db
    .select({ session: sessions, event: events })
    .from(sessions)
    .innerJoin(events, eq(events.id, sessions.eventId))
    .where(eq(sessions.id, sessionId))
    .limit(1);
  if (!row) return null;

  let role: StageRole | null = null;
  let identity = "";
  let name = "";
  let registrationId: string | null = null;

  if (creds.host) {
    const userId = await getUserId();
    if (userId) {
      try {
        await assertMember(userId, row.event.workspaceId, "run_stage");
        role = "host";
        identity = `host-${userId}`;
        name = "Host";
      } catch {
        /* not a member: fall through */
      }
    }
  }
  if (!role && creds.speaker && (await verifySpeakerKey(creds.speaker, sessionId))) {
    role = "speaker";
    identity = `spk-${crypto.randomUUID().slice(0, 8)}`;
    name = "Speaker";
  }
  if (!role && creds.t) {
    const reg = await getAttendee(row.event.id, creds.t);
    // Attendees can only enter while the event is live.
    if (reg && row.event.status === "live") {
      role = "attendee";
      identity = `att-${reg.id}`;
      name = reg.name;
      registrationId = reg.id;
    }
  }
  if (!role) return { ...row, role: null as null };

  const sessionRooms = await db.select().from(rooms).where(eq(rooms.sessionId, sessionId)).orderBy(rooms.name);
  return { ...row, role, identity, name, registrationId, rooms: sessionRooms };
}
