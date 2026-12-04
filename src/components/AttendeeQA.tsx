"use client";

import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { askQuestion, voteQuestion } from "@/app/qa-actions";

type Q = { id: string; body: string; name: string; votes: number; status: "approved" | "answered"; answerText: string | null; onStage: boolean };
type Data = {
  moderated: boolean;
  open: boolean;
  questions: Q[];
  onStage: Q | null;
  mine: { id: string; status: string }[];
  help: { id: string; body: string; answerText: string | null; createdAt: string }[];
  voted: string[];
};

/**
 * Attendee Q&A: ask questions, upvote others', see answers, and a private Help tab.
 * Refreshes every ~8 seconds (with jitter so a big audience doesn't refresh in step).
 */
export default function AttendeeQA({ sessionId, accessToken }: { sessionId: string; accessToken: string }) {
  const [data, setData] = useState<Data | null>(null);
  const [tab, setTab] = useState<"questions" | "help">("questions");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
  const form = useRef<HTMLFormElement>(null);

  const load = useCallback(async () => {
    const r = await fetch(`/api/sessions/${sessionId}/qa?t=${encodeURIComponent(accessToken)}`, { cache: "no-store" });
    if (r.ok) setData(await r.json());
  }, [sessionId, accessToken]);

  useEffect(() => {
    load();
    const every = 7000 + Math.random() * 3000;
    const id = setInterval(() => document.visibilityState === "visible" && load(), every);
    return () => clearInterval(id);
  }, [load]);

  function send(fd: FormData) {
    fd.set("kind", tab === "help" ? "help" : "question");
    start(async () => {
      const r = await askQuestion(sessionId, accessToken, fd);
      if (r.ok) {
        form.current?.reset();
        setMsg({
          ok: true,
          text: tab === "help" ? "Sent to the help desk. Replies appear below." : data?.moderated ? "Sent. It will appear once a moderator approves it." : "Posted.",
        });
        load();
      } else setMsg({ ok: false, text: r.error });
    });
  }

  function vote(id: string) {
    setData((d) =>
      d && {
        ...d,
        voted: d.voted.includes(id) ? d.voted.filter((v) => v !== id) : [...d.voted, id],
        questions: d.questions.map((q) => (q.id === id ? { ...q, votes: q.votes + (d.voted.includes(id) ? -1 : 1) } : q)),
      },
    );
    start(async () => {
      await voteQuestion(sessionId, accessToken, id);
    });
  }

  const waiting = data?.mine.filter((m) => m.status === "pending").length ?? 0;
  const open = data?.questions.filter((q) => q.status === "approved") ?? [];
  const answered = data?.questions.filter((q) => q.status === "answered") ?? [];

  return (
    <div className="flex h-full flex-col rounded-xl border border-slate-800 bg-slate-900 text-slate-200">
      <div className="flex border-b border-slate-800 text-sm">
        {(["questions", "help"] as const).map((t) => (
          <button
            key={t}
            onClick={() => { setTab(t); setMsg(null); }}
            className={`flex-1 px-3 py-2.5 font-medium ${tab === t ? "border-b-2 border-indigo-400 text-white" : "text-slate-400 hover:text-slate-200"}`}
          >
            {t === "questions" ? `Q&A${open.length ? ` (${open.length})` : ""}` : "Help"}
          </button>
        ))}
      </div>

      <div className="flex-1 space-y-2 overflow-y-auto p-3 text-sm">
        {tab === "questions" ? (
          <>
            {data?.onStage && (
              <div className="rounded-lg border border-indigo-500/50 bg-indigo-500/10 p-3">
                <p className="text-xs font-semibold uppercase tracking-wide text-indigo-300">Being answered now</p>
                <p className="mt-1">{data.onStage.body}</p>
              </div>
            )}
            {open.length === 0 && !data?.onStage && <p className="p-2 text-slate-500">No questions yet. Ask the first one!</p>}
            {open.filter((q) => !q.onStage).map((q) => {
              const voted = data?.voted.includes(q.id);
              return (
                <div key={q.id} className="flex gap-3 rounded-lg bg-slate-800 p-3">
                  <button
                    onClick={() => vote(q.id)}
                    aria-pressed={voted}
                    title={voted ? "Remove your vote" : "Vote for this question"}
                    className={`flex h-12 w-10 shrink-0 flex-col items-center justify-center rounded-md text-xs ${voted ? "bg-indigo-600 text-white" : "bg-slate-700 text-slate-300 hover:bg-slate-600"}`}
                  >
                    ▲<span className="font-semibold">{q.votes}</span>
                  </button>
                  <div>
                    <p className="whitespace-pre-wrap">{q.body}</p>
                    <p className="mt-1 text-xs text-slate-400">{q.name}</p>
                  </div>
                </div>
              );
            })}
            {answered.length > 0 && (
              <details className="pt-2">
                <summary className="cursor-pointer text-xs text-slate-400">Answered ({answered.length})</summary>
                <div className="mt-2 space-y-2">
                  {answered.map((q) => (
                    <div key={q.id} className="rounded-lg bg-slate-800/60 p-3">
                      <p className="text-slate-300">{q.body}</p>
                      <p className="mt-1 text-xs text-slate-500">{q.name}</p>
                      <p className="mt-2 border-l-2 border-green-500 pl-2 text-slate-200">{q.answerText ?? "Answered live"}</p>
                    </div>
                  ))}
                </div>
              </details>
            )}
          </>
        ) : (
          <>
            <p className="text-xs text-slate-400">Trouble with sound, video or access? Tell the help desk. Only the organizers see this.</p>
            {data?.help.map((h) => (
              <div key={h.id} className="rounded-lg bg-slate-800 p-3">
                <p>{h.body}</p>
                {h.answerText ? (
                  <p className="mt-2 border-l-2 border-green-500 pl-2 text-slate-200">{h.answerText}</p>
                ) : (
                  <p className="mt-1 text-xs text-amber-300">Waiting for a reply…</p>
                )}
              </div>
            ))}
          </>
        )}
      </div>

      <form ref={form} action={send} className="border-t border-slate-800 p-3">
        {tab === "questions" && waiting > 0 && <p className="mb-2 text-xs text-amber-300">{waiting} of your questions waiting for review</p>}
        <textarea
          name="body"
          rows={2}
          maxLength={500}
          required
          disabled={!data?.open}
          placeholder={!data?.open ? "Closed" : tab === "help" ? "Describe the problem…" : "Ask the speakers a question…"}
          className="w-full rounded-lg border border-slate-700 bg-slate-950 p-2 text-sm text-white outline-none focus:border-indigo-500 disabled:opacity-50"
        />
        <div className="mt-2 flex items-center justify-between gap-2">
          {tab === "questions" ? (
            <label className="flex items-center gap-1.5 text-xs text-slate-400">
              <input type="checkbox" name="anonymous" /> Ask anonymously
            </label>
          ) : <span />}
          <button disabled={pending || !data?.open} className="rounded-lg bg-indigo-600 px-4 py-1.5 text-sm font-medium text-white hover:bg-indigo-500 disabled:opacity-50">
            {pending ? "Sending…" : "Send"}
          </button>
        </div>
        {msg && <p className={`mt-2 text-xs ${msg.ok ? "text-green-400" : "text-red-400"}`}>{msg.text}</p>}
      </form>
    </div>
  );
}
