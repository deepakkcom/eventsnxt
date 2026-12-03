"use client";

import { useCallback, useEffect, useState } from "react";
import { setQuestionAnswered } from "@/app/actions";

type Q = { id: string; name: string; body: string; answered: boolean; createdAt: string };

/** Viewer questions beside the stage, refreshed every few seconds. Hosts can mark them answered. */
export default function QuestionsPanel({ sessionId, creds }: { sessionId: string; creds: { host?: string; speaker?: string } }) {
  const [questions, setQuestions] = useState<Q[]>([]);
  const [canModerate, setCanModerate] = useState(false);
  const [showAnswered, setShowAnswered] = useState(false);

  const credsKey = JSON.stringify(creds);
  const load = useCallback(async () => {
    const qs = new URLSearchParams(Object.entries(JSON.parse(credsKey) as Record<string, string>).filter(([, v]) => v));
    const r = await fetch(`/api/sessions/${sessionId}/questions?${qs}`, { cache: "no-store" });
    if (!r.ok) return;
    const data = await r.json();
    setQuestions(data.questions);
    setCanModerate(data.canModerate);
  }, [sessionId, credsKey]);

  useEffect(() => {
    load();
    const id = setInterval(() => document.visibilityState === "visible" && load(), 5000);
    return () => clearInterval(id);
  }, [load]);

  async function toggle(q: Q) {
    setQuestions((all) => all.map((x) => (x.id === q.id ? { ...x, answered: !q.answered } : x)));
    await setQuestionAnswered(sessionId, q.id, !q.answered);
  }

  const open = questions.filter((q) => !q.answered);
  const done = questions.filter((q) => q.answered);

  return (
    <aside className="flex h-full w-80 shrink-0 flex-col border-l border-slate-800 bg-slate-900 text-slate-200">
      <div className="flex items-center justify-between border-b border-slate-800 px-4 py-3">
        <span className="font-semibold">Questions <span className="text-slate-400">({open.length})</span></span>
        <button onClick={() => setShowAnswered((v) => !v)} className="text-xs text-slate-400 hover:text-white">
          {showAnswered ? "Hide answered" : `Answered (${done.length})`}
        </button>
      </div>
      <div className="flex-1 space-y-2 overflow-y-auto p-3">
        {open.length === 0 && !showAnswered && (
          <p className="p-2 text-sm text-slate-500">Viewers&apos; questions appear here.</p>
        )}
        {[...open, ...(showAnswered ? done : [])].map((q) => (
          <div key={q.id} className={`rounded-lg p-3 text-sm ${q.answered ? "bg-slate-800/50 text-slate-500" : "bg-slate-800"}`}>
            <p className="whitespace-pre-wrap">{q.body}</p>
            <div className="mt-2 flex items-center justify-between text-xs text-slate-400">
              <span>{q.name}</span>
              {canModerate && (
                <button onClick={() => toggle(q)} className="text-indigo-300 hover:text-white">
                  {q.answered ? "Reopen" : "Mark answered"}
                </button>
              )}
            </div>
          </div>
        ))}
      </div>
    </aside>
  );
}
