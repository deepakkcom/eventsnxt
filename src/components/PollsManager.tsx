"use client";

import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { createPoll, deletePoll, setPollStatus } from "@/app/live-actions";
import { PollResultsView, type PollData } from "./PollViews";
import { POLL_KIND_LABELS, type PollKind } from "@/lib/poll-results";

type TeamPoll = PollData & { correctIndex: number | null; texts: { name: string; text: string }[] };

/** Prepare polls before the event, launch and close them live, and see full results. */
export default function PollsManager({ sessionId }: { sessionId: string }) {
  const [list, setList] = useState<TeamPoll[]>([]);
  const [board, setBoard] = useState<{ name: string; correct: number; answered: number }[]>([]);
  const [kind, setKind] = useState<PollKind>("single");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const form = useRef<HTMLFormElement>(null);

  const load = useCallback(async () => {
    const r = await fetch(`/api/sessions/${sessionId}/polls`, { cache: "no-store" });
    if (!r.ok) return setError("Your role can't manage polls.");
    const d = await r.json();
    setList(d.polls);
    setBoard(d.leaderboard);
  }, [sessionId]);

  useEffect(() => {
    load();
    const id = setInterval(() => document.visibilityState === "visible" && load(), 4000);
    return () => clearInterval(id);
  }, [load]);

  const run = (fn: () => Promise<{ ok: boolean; error?: string }>, after?: () => void) =>
    start(async () => {
      const r = await fn();
      setError(r.ok ? null : (r.error ?? "Something went wrong"));
      if (r.ok) after?.();
      await load();
    });

  const choices = kind === "single" || kind === "multiple" || kind === "quiz";

  return (
    <div className="grid gap-6 lg:grid-cols-5">
      <form
        ref={form}
        action={(fd) => run(() => createPoll(sessionId, fd), () => { form.current?.reset(); setKind("single"); })}
        className="card space-y-3 lg:col-span-2"
      >
        <h2 className="font-semibold">Prepare a poll</h2>
        {error && <p className="rounded-lg bg-red-50 p-2 text-sm text-red-700">{error}</p>}
        <div><label className="label">Question</label><input name="question" className="input" required maxLength={300} /></div>
        <div>
          <label className="label">Format</label>
          <select name="kind" value={kind} onChange={(e) => setKind(e.target.value as PollKind)} className="input">
            {(Object.keys(POLL_KIND_LABELS) as PollKind[]).map((k) => <option key={k} value={k}>{POLL_KIND_LABELS[k]}</option>)}
          </select>
        </div>
        {choices && (
          <div>
            <label className="label">Choices (one per line, up to 8)</label>
            <textarea name="options" rows={4} className="input" placeholder={"Option A\nOption B\nOption C"} />
          </div>
        )}
        {kind === "quiz" && (
          <div><label className="label">Correct choice number</label><input name="correct" type="number" min={1} max={8} defaultValue={1} className="input w-24" /></div>
        )}
        {kind !== "open_text" && (
          <div>
            <label className="label">Show results to attendees</label>
            <select name="showResults" defaultValue={kind === "quiz" ? "after_close" : "live"} className="input">
              {kind !== "quiz" && <option value="live">Live, as votes come in</option>}
              <option value="after_close">When the poll closes</option>
              <option value="hidden">Never (organizers only)</option>
            </select>
          </div>
        )}
        {kind === "open_text" && <p className="text-xs text-slate-500">Open-text answers are only visible to your team.</p>}
        <button disabled={pending} className="btn-primary w-full">Save as draft</button>
      </form>

      <div className="space-y-3 lg:col-span-3">
        <h2 className="font-semibold">Polls ({list.length})</h2>
        {list.length === 0 && <p className="text-sm text-slate-500">No polls yet. Hosts and speakers can launch saved polls from the stage too.</p>}
        {list.map((p) => (
          <div key={p.id} className={`card p-4 ${p.status === "open" ? "border-indigo-400 ring-2 ring-indigo-100" : ""}`}>
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs text-slate-500">
                  {POLL_KIND_LABELS[p.kind]} · {p.status === "open" ? <span className="font-semibold text-indigo-700">LIVE</span> : p.status} · {p.responses} responses
                </p>
                <p className="font-medium">{p.question}</p>
              </div>
              <div className="flex shrink-0 gap-1">
                {p.status === "open" ? (
                  <button onClick={() => run(() => setPollStatus(sessionId, p.id, "closed"))} disabled={pending} className="btn-secondary py-1">Close</button>
                ) : (
                  <button onClick={() => run(() => setPollStatus(sessionId, p.id, "open"))} disabled={pending} className="btn-primary py-1">{p.status === "closed" ? "Reopen" : "Launch"}</button>
                )}
                {p.status !== "open" && <button onClick={() => run(() => deletePoll(sessionId, p.id))} disabled={pending} className="px-2 text-xs text-red-600">Delete</button>}
              </div>
            </div>
            {p.status !== "draft" && (
              <div className="mt-3">
                <PollResultsView poll={p} />
                {p.texts.length > 0 && (
                  <ul className="mt-2 max-h-48 space-y-1 overflow-y-auto text-sm">
                    {p.texts.map((t, i) => <li key={i} className="rounded bg-slate-50 px-2 py-1">{t.text} <span className="text-xs text-slate-400">· {t.name}</span></li>)}
                  </ul>
                )}
              </div>
            )}
          </div>
        ))}
        {board.length > 0 && (
          <div className="card">
            <h3 className="font-semibold">Quiz leaderboard</h3>
            <ol className="mt-2 space-y-1 text-sm">
              {board.map((l, i) => <li key={i} className="flex justify-between"><span>{i + 1}. {l.name}</span><span className="text-slate-500">{l.correct} correct of {l.answered}</span></li>)}
            </ol>
          </div>
        )}
      </div>
    </div>
  );
}
