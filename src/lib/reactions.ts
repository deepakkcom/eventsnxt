import "server-only";

/**
 * Emoji reactions, counted in memory per session. Everyone polls the running totals and
 * animates the difference, so reactions reach broadcast viewers who aren't on LiveKit.
 * (Single-instance only: if the app ever runs on several instances, move this to Redis.)
 */
export const REACTIONS = ["👏", "❤️", "😂", "🎉", "🙌"] as const;
export type Reaction = (typeof REACTIONS)[number];

// Kept on globalThis: Next.js can load this module more than once (server actions vs route
// handlers), and both must see the same counts.
const g = globalThis as unknown as { __esReactions?: { totals: Map<string, Record<string, number>>; lastSent: Map<string, number> } };
g.__esReactions ??= { totals: new Map(), lastSent: new Map() };
const { totals, lastSent } = g.__esReactions;

export function addReaction(sessionId: string, who: string, emoji: string) {
  if (!(REACTIONS as readonly string[]).includes(emoji)) return false;
  const key = `${sessionId}:${who}`;
  const now = Date.now();
  if (now - (lastSent.get(key) ?? 0) < 600) return false; // at most ~2 a second per person
  lastSent.set(key, now);
  if (lastSent.size > 50_000) lastSent.clear();
  const t = totals.get(sessionId) ?? {};
  t[emoji] = (t[emoji] ?? 0) + 1;
  totals.set(sessionId, t);
  return true;
}

export function reactionTotals(sessionId: string) {
  return totals.get(sessionId) ?? {};
}
