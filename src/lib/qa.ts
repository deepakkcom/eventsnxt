import "server-only";
import { and, desc, eq, inArray, isNotNull, ne } from "drizzle-orm";
import { db, events, questionVotes, registrations, sessionQuestions, sessions, workspaces } from "@/db";
import { PLANS } from "@/lib/plans";

/** Whether questions wait for a moderator before being shown (plan feature). */
export async function moderationOn(sessionId: string) {
  const [row] = await db
    .select({ plan: workspaces.plan, status: events.status, eventId: events.id })
    .from(sessions)
    .innerJoin(events, eq(events.id, sessions.eventId))
    .innerJoin(workspaces, eq(workspaces.id, events.workspaceId))
    .where(eq(sessions.id, sessionId))
    .limit(1);
  return row ? { moderated: PLANS[row.plan].qaModeration, eventStatus: row.status, eventId: row.eventId } : null;
}

export type PublicQuestion = {
  id: string;
  body: string;
  name: string;
  votes: number;
  status: "approved" | "answered";
  answerText: string | null;
  onStage: boolean;
};

type Cached = { at: number; questions: PublicQuestion[]; onStage: PublicQuestion | null };
// Shared across module copies (server actions and route handlers) so invalidation reaches every reader.
const gq = globalThis as unknown as { __esQaCache?: Map<string, Cached> };
const cache = (gq.__esQaCache ??= new Map<string, Cached>());
const TTL_MS = 3000;

/**
 * Approved and answered questions everyone can see, most-voted first.
 * Cached for a few seconds: a large audience polling this hits the database once per interval.
 */
export async function publicQuestions(sessionId: string) {
  const hit = cache.get(sessionId);
  if (hit && Date.now() - hit.at < TTL_MS) return hit;
  const rows = await db
    .select()
    .from(sessionQuestions)
    .where(
      and(
        eq(sessionQuestions.sessionId, sessionId),
        eq(sessionQuestions.kind, "question"),
        inArray(sessionQuestions.status, ["approved", "answered"]),
      ),
    )
    .orderBy(desc(sessionQuestions.votes), desc(sessionQuestions.createdAt))
    .limit(300);
  const questions: PublicQuestion[] = rows.map((q) => ({
    id: q.id,
    body: q.body,
    name: q.anonymous ? "Anonymous" : q.name,
    votes: q.votes,
    status: q.status as "approved" | "answered",
    answerText: q.answerText,
    onStage: Boolean(q.onStageAt) && q.status === "approved",
  }));
  const entry = { at: Date.now(), questions, onStage: questions.find((q) => q.onStage) ?? null };
  cache.set(sessionId, entry);
  if (cache.size > 500) cache.delete(cache.keys().next().value!);
  return entry;
}

/** Drop the cached list after a change, so the change shows on the next refresh. */
export function invalidateQuestions(sessionId: string) {
  cache.delete(sessionId);
}

/** The asking attendee's own items: pending questions, help requests and their votes. */
export async function attendeeExtras(sessionId: string, registrationId: string) {
  const own = await db
    .select()
    .from(sessionQuestions)
    .where(and(eq(sessionQuestions.sessionId, sessionId), eq(sessionQuestions.registrationId, registrationId)))
    .orderBy(desc(sessionQuestions.createdAt))
    .limit(50);
  const voted = await db
    .select({ id: questionVotes.questionId })
    .from(questionVotes)
    .innerJoin(sessionQuestions, eq(sessionQuestions.id, questionVotes.questionId))
    .where(and(eq(questionVotes.registrationId, registrationId), eq(sessionQuestions.sessionId, sessionId)));
  return {
    mine: own.filter((q) => q.kind === "question").map((q) => ({ id: q.id, status: q.status })),
    help: own
      .filter((q) => q.kind === "help")
      .map((q) => ({ id: q.id, body: q.body, answerText: q.answerText, createdAt: q.createdAt })),
    voted: voted.map((v) => v.id),
  };
}

/** Registration for a join token, if it belongs to this session's event and is approved. */
export async function attendeeForSession(sessionId: string, accessToken: string | null | undefined) {
  if (!accessToken) return null;
  const [row] = await db
    .select({ reg: registrations, eventId: sessions.eventId })
    .from(registrations)
    .innerJoin(sessions, eq(sessions.eventId, registrations.eventId))
    .where(and(eq(registrations.accessToken, accessToken), eq(sessions.id, sessionId)))
    .limit(1);
  if (!row || row.reg.status !== "approved") return null;
  return row.reg;
}

/** Everything for the moderation console. */
export async function moderationQueue(sessionId: string) {
  const rows = await db
    .select()
    .from(sessionQuestions)
    .where(eq(sessionQuestions.sessionId, sessionId))
    .orderBy(desc(sessionQuestions.createdAt))
    .limit(1000);
  return rows;
}

export async function questionsForExport(eventId: string) {
  return db
    .select({ q: sessionQuestions, sessionTitle: sessions.title })
    .from(sessionQuestions)
    .innerJoin(sessions, eq(sessions.id, sessionQuestions.sessionId))
    .where(and(eq(sessions.eventId, eventId), ne(sessionQuestions.status, "hidden"), isNotNull(sessionQuestions.id)))
    .orderBy(sessions.startsAt, desc(sessionQuestions.votes));
}
