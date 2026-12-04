"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";

export const REACTION_EMOJIS = ["👏", "❤️", "😂", "🎉", "🙌"];

type Ctx = { report: (totals: Record<string, number>) => void; local: (emoji: string) => void; bubbles: Bubble[] };
type Bubble = { id: number; emoji: string; left: number };

const ReactionsContext = createContext<Ctx | null>(null);

/**
 * Shares reaction totals between the panel that polls the server and the overlay on the video.
 * New reactions since the last poll float up the screen (capped so a big audience stays readable).
 */
export function ReactionsProvider({ children }: { children: React.ReactNode }) {
  const [bubbles, setBubbles] = useState<Bubble[]>([]);
  const last = useRef<Record<string, number> | null>(null);
  const seq = useRef(0);

  const spawn = useCallback((emoji: string, delayMs: number) => {
    setTimeout(() => {
      const id = ++seq.current;
      setBubbles((b) => [...b.slice(-40), { id, emoji, left: 5 + Math.random() * 25 }]);
      setTimeout(() => setBubbles((b) => b.filter((x) => x.id !== id)), 3200);
    }, delayMs);
  }, []);

  const report = useCallback(
    (totals: Record<string, number>) => {
      const prev = last.current;
      last.current = { ...totals };
      if (!prev) return; // first load: don't replay history
      const fresh: string[] = [];
      for (const [e, n] of Object.entries(totals)) for (let i = 0; i < Math.min(n - (prev[e] ?? 0), 8); i++) fresh.push(e);
      fresh.slice(0, 20).forEach((e, i) => spawn(e, i * 250 + Math.random() * 200));
    },
    [spawn],
  );

  const local = useCallback((emoji: string) => {
    if (last.current) last.current[emoji] = (last.current[emoji] ?? 0) + 1; // don't double-count our own
    spawn(emoji, 0);
  }, [spawn]);

  return <ReactionsContext.Provider value={{ report, local, bubbles }}>{children}</ReactionsContext.Provider>;
}

export function useReactions() {
  return useContext(ReactionsContext);
}

/** Floating emojis; place inside a `relative` container over the video. */
export function ReactionsOverlay() {
  const ctx = useReactions();
  useEffect(() => {
    if (document.getElementById("reaction-float-css")) return;
    const style = document.createElement("style");
    style.id = "reaction-float-css";
    style.textContent = "@keyframes reactionFloat{0%{transform:translateY(0) scale(.8);opacity:0}10%{opacity:1}100%{transform:translateY(-260px) scale(1.3);opacity:0}}";
    document.head.appendChild(style);
  }, []);
  if (!ctx) return null;
  return (
    <div className="pointer-events-none absolute inset-0 z-20 overflow-hidden" aria-hidden>
      {ctx.bubbles.map((b) => (
        <span key={b.id} className="absolute bottom-16 text-3xl" style={{ left: `${b.left}%`, animation: "reactionFloat 3s ease-out forwards" }}>
          {b.emoji}
        </span>
      ))}
    </div>
  );
}
