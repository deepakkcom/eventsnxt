/**
 * Poll answer checking and results maths. No database or server imports, so it can be
 * shared with the browser and tested directly.
 */

export type PollKind = "single" | "multiple" | "rating" | "nps" | "word_cloud" | "open_text" | "quiz";
export type Answer = number | number[] | string;

export const POLL_KIND_LABELS: Record<PollKind, string> = {
  single: "Single choice",
  multiple: "Multiple choice",
  rating: "Rating (1–5 stars)",
  nps: "NPS (0–10)",
  word_cloud: "Word cloud",
  open_text: "Open text",
  quiz: "Quiz (one right answer)",
};

/** Returns a cleaned answer, or null if it isn't valid for this poll. */
export function validAnswer(kind: PollKind, options: string[], raw: unknown): Answer | null {
  switch (kind) {
    case "single":
    case "quiz": {
      const i = Number(raw);
      return Number.isInteger(i) && i >= 0 && i < options.length ? i : null;
    }
    case "multiple": {
      if (!Array.isArray(raw)) return null;
      const picks = [...new Set(raw.map(Number))].filter((i) => Number.isInteger(i) && i >= 0 && i < options.length).sort((a, b) => a - b);
      return picks.length ? picks : null;
    }
    case "rating": {
      const n = Number(raw);
      return Number.isInteger(n) && n >= 1 && n <= 5 ? n : null;
    }
    case "nps": {
      const n = Number(raw);
      return Number.isInteger(n) && n >= 0 && n <= 10 ? n : null;
    }
    case "word_cloud": {
      // Up to 3 words, letters/numbers only, lower-cased so "AI" and "ai" count together.
      const words = String(raw ?? "")
        .toLowerCase()
        .replace(/[^\p{L}\p{M}\p{N}\s-]/gu, " ")
        .split(/\s+/)
        .filter(Boolean)
        .slice(0, 3)
        .join(" ")
        .slice(0, 40);
      return words.length ? words : null;
    }
    case "open_text": {
      const t = String(raw ?? "").trim().slice(0, 300);
      return t.length ? t : null;
    }
  }
}

export type PollResults =
  | { kind: "choice"; total: number; counts: number[]; correctIndex: number | null }
  | { kind: "rating"; total: number; average: number; distribution: number[] }
  | { kind: "nps"; total: number; score: number; promoters: number; passives: number; detractors: number; distribution: number[] }
  | { kind: "words"; total: number; words: { text: string; count: number }[] }
  | { kind: "text"; total: number };

/** Aggregates answers. Open-text answers themselves are only returned to the team (see textAnswers). */
export function computeResults(
  kind: PollKind,
  options: string[],
  answers: Answer[],
  correctIndex: number | null,
  revealCorrect: boolean,
): PollResults {
  const total = answers.length;
  switch (kind) {
    case "single":
    case "quiz":
    case "multiple": {
      const counts = options.map(() => 0);
      for (const a of answers) for (const i of Array.isArray(a) ? a : [a as number]) if (counts[i] !== undefined) counts[i]++;
      return { kind: "choice", total, counts, correctIndex: kind === "quiz" && revealCorrect ? correctIndex : null };
    }
    case "rating": {
      const distribution = [0, 0, 0, 0, 0];
      let sum = 0;
      for (const a of answers) {
        distribution[(a as number) - 1]++;
        sum += a as number;
      }
      return { kind: "rating", total, average: total ? Math.round((sum / total) * 10) / 10 : 0, distribution };
    }
    case "nps": {
      const distribution = Array(11).fill(0) as number[];
      for (const a of answers) distribution[a as number]++;
      const promoters = distribution[9] + distribution[10];
      const detractors = distribution.slice(0, 7).reduce((x, y) => x + y, 0);
      const passives = total - promoters - detractors;
      const score = total ? Math.round(((promoters - detractors) / total) * 100) : 0;
      return { kind: "nps", total, score, promoters, passives, detractors, distribution };
    }
    case "word_cloud": {
      const map = new Map<string, number>();
      for (const a of answers) map.set(a as string, (map.get(a as string) ?? 0) + 1);
      const words = [...map.entries()]
        .map(([text, count]) => ({ text, count }))
        .sort((a, b) => b.count - a.count || a.text.localeCompare(b.text))
        .slice(0, 40);
      return { kind: "words", total, words };
    }
    case "open_text":
      return { kind: "text", total };
  }
}

/** Quiz leaderboard: correct answers per attendee across the session's closed quizzes. */
export function leaderboard(
  quizzes: { correctIndex: number | null; responses: { registrationId: string; name: string; answer: Answer }[] }[],
  limit = 10,
) {
  const score = new Map<string, { name: string; correct: number; answered: number }>();
  for (const q of quizzes) {
    for (const r of q.responses) {
      const s = score.get(r.registrationId) ?? { name: r.name, correct: 0, answered: 0 };
      s.answered++;
      if (q.correctIndex !== null && r.answer === q.correctIndex) s.correct++;
      score.set(r.registrationId, s);
    }
  }
  return [...score.values()].sort((a, b) => b.correct - a.correct || a.name.localeCompare(b.name)).slice(0, limit);
}

/** Whether attendees may see results right now. */
export function resultsVisible(showResults: "live" | "after_close" | "hidden", status: "draft" | "open" | "closed") {
  return showResults === "live" || (showResults === "after_close" && status === "closed");
}
