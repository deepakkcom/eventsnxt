import "server-only";
import { and, desc, eq, inArray } from "drizzle-orm";
import { db, pollResponses, polls } from "@/db";
import { computeResults, leaderboard, resultsVisible, type Answer, type PollKind } from "@/lib/poll-results";

type PollRow = typeof polls.$inferSelect;

async function answersFor(pollIds: string[]) {
  if (!pollIds.length) return [];
  return db.select().from(pollResponses).where(inArray(pollResponses.pollId, pollIds));
}

function view(p: PollRow, answers: { answer: unknown }[], forTeam: boolean) {
  const visible = forTeam || resultsVisible(p.showResults, p.status);
  return {
    id: p.id,
    question: p.question,
    kind: p.kind as PollKind,
    options: p.options,
    status: p.status,
    showResults: p.showResults,
    responses: answers.length,
    results: visible
      ? computeResults(p.kind as PollKind, p.options, answers.map((a) => a.answer as Answer), p.correctIndex, forTeam || p.status === "closed")
      : null,
  };
}

export type PollView = ReturnType<typeof view>;

type Cached = { at: number; poll: PollView | null; board: ReturnType<typeof leaderboard> };
// Shared across module copies (server actions and route handlers) so invalidation reaches every reader.
const gp = globalThis as unknown as { __esPollCache?: Map<string, Cached> };
const cache = (gp.__esPollCache ??= new Map<string, Cached>());
const TTL_MS = 3000;

/**
 * What attendees and the stage see: the open poll, or the last closed one for 2 minutes
 * after it closes (so people see final results). Cached for a few seconds per session.
 */
export async function currentPoll(sessionId: string) {
  const hit = cache.get(sessionId);
  if (hit && Date.now() - hit.at < TTL_MS) return hit;
  const [open] = await db.select().from(polls).where(and(eq(polls.sessionId, sessionId), eq(polls.status, "open"))).orderBy(desc(polls.openedAt)).limit(1);
  let p = open;
  if (!p) {
    const [last] = await db.select().from(polls).where(and(eq(polls.sessionId, sessionId), eq(polls.status, "closed"))).orderBy(desc(polls.closedAt)).limit(1);
    if (last?.closedAt && Date.now() - last.closedAt.getTime() < 120_000) p = last;
  }
  const poll = p ? view(p, await answersFor([p.id]), false) : null;
  const board = p?.kind === "quiz" && p.status === "closed" ? await quizLeaderboard(sessionId) : [];
  const entry = { at: Date.now(), poll, board };
  cache.set(sessionId, entry);
  if (cache.size > 500) cache.delete(cache.keys().next().value!);
  return entry;
}

export function invalidatePolls(sessionId: string) {
  cache.delete(sessionId);
}

export async function quizLeaderboard(sessionId: string) {
  const quizzes = await db.select().from(polls).where(and(eq(polls.sessionId, sessionId), eq(polls.kind, "quiz"), eq(polls.status, "closed")));
  const answers = await answersFor(quizzes.map((q) => q.id));
  return leaderboard(
    quizzes.map((q) => ({
      correctIndex: q.correctIndex,
      responses: answers.filter((a) => a.pollId === q.id).map((a) => ({ registrationId: a.registrationId, name: a.name, answer: a.answer as Answer })),
    })),
  );
}

/** Everything for the team: all polls with full results, open-text answers, leaderboard. */
export async function pollsForTeam(sessionId: string) {
  const rows = await db.select().from(polls).where(eq(polls.sessionId, sessionId)).orderBy(polls.createdAt);
  const answers = await answersFor(rows.map((r) => r.id));
  return {
    polls: rows.map((p) => {
      const mine = answers.filter((a) => a.pollId === p.id);
      return {
        ...view(p, mine, true),
        correctIndex: p.correctIndex,
        texts: p.kind === "open_text" ? mine.map((a) => ({ name: a.name, text: String(a.answer) })) : [],
      };
    }),
    leaderboard: await quizLeaderboard(sessionId),
  };
}

export async function myPollAnswer(pollId: string, registrationId: string) {
  const [r] = await db
    .select({ answer: pollResponses.answer })
    .from(pollResponses)
    .where(and(eq(pollResponses.pollId, pollId), eq(pollResponses.registrationId, registrationId)))
    .limit(1);
  return r ? (r.answer as Answer) : null;
}
