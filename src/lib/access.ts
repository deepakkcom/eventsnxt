import "server-only";
import { and, eq } from "drizzle-orm";
import { db, events, handRaises, rooms, sessions } from "@/db";
import { assertMember, getUserId } from "@/lib/auth";
import { verifySpeakerKey, type StageRole } from "@/lib/livekit";
import { getAttendee } from "@/lib/public";

export type StageCredentials = { t?: string; speaker?: string; host?: string; guest?: string };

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
  let guest = false;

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
      identity = `att-${reg.id}`;
      name = reg.name;
      registrationId = reg.id;
      role = "attendee";
      // An attendee the host brought on stage joins as a speaker (camera and mic).
      if (creds.guest) {
        const [hand] = await db
          .select({ status: handRaises.status })
          .from(handRaises)
          .where(and(eq(handRaises.sessionId, sessionId), eq(handRaises.registrationId, reg.id)))
          .limit(1);
        if (hand?.status === "invited") {
          role = "speaker";
          guest = true;
        }
      }
    }
  }
  if (!role) return { ...row, role: null as null };

  const sessionRooms = await db.select().from(rooms).where(eq(rooms.sessionId, sessionId)).orderBy(rooms.name);
  return { ...row, role, identity, name, registrationId, guest, rooms: sessionRooms };
}
