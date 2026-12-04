import "server-only";
import { and, count, gte, inArray, isNotNull, lte, eq } from "drizzle-orm";
import { db, events, sessions } from "@/db";

/** How long before a session starts we treat the platform as "in use". */
const LEAD_MINUTES = 60;

/**
 * Whether any event is live or about to be, used to hold deploys and shown in /admin.
 * Counts only, so it's safe to expose publicly.
 */
export async function liveStatus() {
  const now = new Date();
  const soon = new Date(now.getTime() + LEAD_MINUTES * 60_000);
  const [[live], [broadcasts], [scheduled]] = await Promise.all([
    db.select({ n: count() }).from(events).where(eq(events.status, "live")),
    db.select({ n: count() }).from(sessions).where(isNotNull(sessions.egressId)),
    db
      .select({ n: count() })
      .from(sessions)
      .innerJoin(events, eq(events.id, sessions.eventId))
      .where(and(inArray(events.status, ["published", "live"]), lte(sessions.startsAt, soon), gte(sessions.endsAt, now))),
  ]);
  const busy = live.n > 0 || broadcasts.n > 0 || scheduled.n > 0;
  return { busy, liveEvents: live.n, broadcasts: broadcasts.n, sessionsNow: scheduled.n, leadMinutes: LEAD_MINUTES };
}
