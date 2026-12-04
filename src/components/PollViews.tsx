"use client";

import { useState } from "react";
import type { PollResults } from "@/lib/poll-results";

export type PollData = {
  id: string;
  question: string;
  kind: "single" | "multiple" | "rating" | "nps" | "word_cloud" | "open_text" | "quiz";
  options: string[];
  status: "draft" | "open" | "closed";
  showResults: "live" | "after_close" | "hidden";
  responses: number;
  results: PollResults | null;
};

const pct = (n: number, total: number) => (total ? Math.round((n / total) * 100) : 0);

/** Bars, averages, NPS and word clouds. `dark` for the stage/attendee panels. */
export function PollResultsView({ poll, dark = false }: { poll: PollData; dark?: boolean }) {
  const r = poll.results;
  const muted = dark ? "text-slate-400" : "text-slate-500";
  const track = dark ? "bg-slate-700" : "bg-slate-100";
  if (!r) return <p className={`text-xs ${muted}`}>{poll.responses} responses. Results are shared later.</p>;
  if (r.kind === "choice") {
    return (
      <div className="space-y-1.5">
        {poll.options.map((o, i) => {
          const p = pct(r.counts[i], poll.kind === "multiple" ? r.total : r.total);
          const right = r.correctIndex === i;
          return (
            <div key={i}>
              <div className="flex justify-between text-xs">
                <span className={right ? "font-semibold text-green-500" : ""}>{right && "✓ "}{o}</span>
                <span className={muted}>{p}% ({r.counts[i]})</span>
              </div>
              <div className={`mt-0.5 h-2 rounded ${track}`}>
                <div className={`h-2 rounded ${right ? "bg-green-500" : "bg-indigo-500"}`} style={{ width: `${p}%` }} />
              </div>
            </div>
          );
        })}
        <p className={`text-xs ${muted}`}>{r.total} {r.total === 1 ? "response" : "responses"}</p>
      </div>
    );
  }
  if (r.kind === "rating") {
    return (
      <div>
        <p className="text-2xl font-bold">{r.average.toFixed(1)} <span className="text-base text-amber-400">★</span></p>
        <div className="mt-1 flex items-end gap-1">
          {r.distribution.map((n, i) => (
            <div key={i} className="flex-1 text-center text-[10px]">
              <div className="mx-auto w-full rounded bg-amber-400" style={{ height: `${Math.max(2, pct(n, r.total) * 0.5)}px` }} />
              <span className={muted}>{i + 1}★</span>
            </div>
          ))}
        </div>
        <p className={`mt-1 text-xs ${muted}`}>{r.total} ratings</p>
      </div>
    );
  }
  if (r.kind === "nps") {
    return (
      <div>
        <p className="text-2xl font-bold">NPS {r.score > 0 ? `+${r.score}` : r.score}</p>
        <div className="mt-1 flex h-2 overflow-hidden rounded">
          <div className="bg-red-500" style={{ width: `${pct(r.detractors, r.total)}%` }} />
          <div className="bg-slate-400" style={{ width: `${pct(r.passives, r.total)}%` }} />
          <div className="bg-green-500" style={{ width: `${pct(r.promoters, r.total)}%` }} />
        </div>
        <p className={`mt-1 text-xs ${muted}`}>
          {pct(r.promoters, r.total)}% promoters · {pct(r.passives, r.total)}% passives · {pct(r.detractors, r.total)}% detractors · {r.total} responses
        </p>
      </div>
    );
  }
  if (r.kind === "words") {
    const max = Math.max(1, ...r.words.map((w) => w.count));
    return (
      <div>
        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
          {r.words.map((w) => (
            <span key={w.text} style={{ fontSize: `${12 + (w.count / max) * 18}px`, opacity: 0.55 + (w.count / max) * 0.45 }} className="font-semibold text-indigo-400">
              {w.text}
            </span>
          ))}
        </div>
        <p className={`mt-1 text-xs ${muted}`}>{r.total} responses</p>
      </div>
    );
  }
  return <p className={`text-xs ${muted}`}>{r.total} responses (visible to the organizers)</p>;
}

/** The attendee's voting card for the open poll. */
export function PollAnswerCard({
  poll,
  myAnswer,
  onAnswer,
  pending,
}: {
  poll: PollData;
  myAnswer: unknown;
  onAnswer: (answer: unknown) => void;
  pending: boolean;
}) {
  const [multi, setMulti] = useState<number[]>(Array.isArray(myAnswer) ? (myAnswer as number[]) : []);
  const [text, setText] = useState("");
  const answered = myAnswer !== null && myAnswer !== undefined;
  const open = poll.status === "open";
  const btn = (on: boolean) =>
    `rounded-lg px-3 py-2 text-left text-sm transition disabled:opacity-60 ${on ? "bg-indigo-600 text-white" : "bg-slate-800 hover:bg-slate-700"}`;

  return (
    <div className="space-y-2">
      <p className="font-medium">{poll.question}</p>
      {open && (poll.kind === "single" || poll.kind === "quiz") && (
        <div className="grid gap-1.5">
          {poll.options.map((o, i) => (
            <button key={i} disabled={pending} onClick={() => onAnswer(i)} className={btn(myAnswer === i)}>{o}</button>
          ))}
        </div>
      )}
      {open && poll.kind === "multiple" && (
        <div className="grid gap-1.5">
          {poll.options.map((o, i) => (
            <button key={i} disabled={pending} onClick={() => setMulti((m) => (m.includes(i) ? m.filter((x) => x !== i) : [...m, i]))} className={btn(multi.includes(i))}>
              {multi.includes(i) ? "☑" : "☐"} {o}
            </button>
          ))}
          <button disabled={pending || !multi.length} onClick={() => onAnswer(multi)} className="rounded-lg bg-indigo-600 py-1.5 text-sm font-medium text-white disabled:opacity-50">
            {answered ? "Update answer" : "Submit"}
          </button>
        </div>
      )}
      {open && poll.kind === "rating" && (
        <div className="flex gap-1">
          {[1, 2, 3, 4, 5].map((n) => (
            <button key={n} disabled={pending} onClick={() => onAnswer(n)} className={`text-2xl ${typeof myAnswer === "number" && myAnswer >= n ? "text-amber-400" : "text-slate-600 hover:text-amber-300"}`} aria-label={`${n} stars`}>★</button>
          ))}
        </div>
      )}
      {open && poll.kind === "nps" && (
        <div>
          <div className="grid grid-cols-11 gap-0.5">
            {Array.from({ length: 11 }, (_, n) => (
              <button key={n} disabled={pending} onClick={() => onAnswer(n)} className={`rounded py-1.5 text-xs ${myAnswer === n ? "bg-indigo-600 text-white" : "bg-slate-800 hover:bg-slate-700"}`}>{n}</button>
            ))}
          </div>
          <div className="mt-1 flex justify-between text-[10px] text-slate-500"><span>Not likely</span><span>Very likely</span></div>
        </div>
      )}
      {open && (poll.kind === "word_cloud" || poll.kind === "open_text") && (
        <form onSubmit={(e) => { e.preventDefault(); if (text.trim()) { onAnswer(text); setText(""); } }} className="flex gap-1.5">
          <input
            value={text}
            onChange={(e) => setText(e.target.value)}
            maxLength={poll.kind === "word_cloud" ? 40 : 300}
            placeholder={poll.kind === "word_cloud" ? "One to three words" : "Your answer"}
            className="min-w-0 flex-1 rounded-lg border border-slate-700 bg-slate-950 px-2 py-1.5 text-sm text-white outline-none focus:border-indigo-500"
          />
          <button disabled={pending} className="rounded-lg bg-indigo-600 px-3 text-sm text-white disabled:opacity-50">Send</button>
        </form>
      )}
      {answered && open && <p className="text-xs text-green-400">Answer received{poll.kind !== "word_cloud" && poll.kind !== "open_text" ? " (you can change it until the poll closes)" : ""}.</p>}
      {!open && <p className="text-xs text-slate-400">Poll closed.</p>}
      <PollResultsView poll={poll} dark />
    </div>
  );
}
