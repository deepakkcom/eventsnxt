import type { SearchEntry } from "./index";

/** Lowercase words, keeping letters/marks/numbers in any script (Hindi included). */
export function words(q: string) {
  return q.toLowerCase().match(/[\p{L}\p{M}\p{N}]+/gu) ?? [];
}

/** Crude English stemming so "streaming", "streams", "streamed" all match "stream". */
function stem(w: string) {
  if (w.length > 5 && w.endsWith("ing")) return w.slice(0, -3);
  if (w.length > 4 && w.endsWith("ed")) return w.slice(0, -2);
  if (w.length > 4 && w.endsWith("es")) return w.slice(0, -2);
  if (w.length > 3 && w.endsWith("s") && !w.endsWith("ss")) return w.slice(0, -1);
  return w;
}

const STOP = new Set(["how", "do", "i", "to", "the", "a", "an", "can", "my", "is", "what", "why", "of", "in", "on", "for", "and", "it", "with", "me", "does"]);

/**
 * Ranks articles for a query: every meaningful word must appear somewhere (prefix match,
 * so "stream" finds "streaming"); title and keyword hits count most.
 */
export function search(index: SearchEntry[], query: string) {
  const terms = words(query).filter((w) => !STOP.has(w));
  if (terms.length === 0) return [];
  const scored = index.flatMap((a) => {
    const fields = {
      title: words(a.title),
      keywords: words(a.keywords),
      summary: words(a.summary),
      text: words(a.text),
    };
    let score = 0;
    for (const t of terms) {
      const st = stem(t);
      const hit = (ws: string[]) => ws.some((w) => w.startsWith(t) || stem(w).startsWith(st));
      const s = (hit(fields.title) ? 6 : 0) + (hit(fields.keywords) ? 4 : 0) + (hit(fields.summary) ? 2 : 0) + (hit(fields.text) ? 1 : 0);
      if (s === 0) return [];
      score += s;
    }
    return [{ a, score }];
  });
  return scored.sort((x, y) => y.score - x.score).map((x) => x.a);
}
