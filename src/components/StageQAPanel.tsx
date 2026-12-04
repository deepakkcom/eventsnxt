"use client";

import { useCallback, useEffect, useState, useTransition } from "react";
import { answeredLive, pushToStage } from "@/app/qa-actions";

type Q = { id: string; body: string; name: string; votes: number };

/**
 * Beside the stage. Speakers see only the "Next question" the moderators sent, so they aren't
 * distracted by the full list. Hosts also see the top questions and can send one themselves.
 */
export default function StageQAPanel({
  sessionId,
  creds,
  moderationUrl,
}: {
  sessionId: string;
  creds: { host?: string; speaker?: string };
  moderationUrl?: string;
}) {
  const [onStage, setOnStage] = useState<Q | null>(null);
  const [queue, setQueue] = useState<Q[]>([]);
  const [isHost, setIsHost] = useState(false);
  const [pending, start] = useTransition();
  const credsKey = JSON.stringify(creds);

  const load = useCallback(async () => {
    const qs = new URLSearchParams(Object.entries(JSON.parse(credsKey) as Record<string, string>).filter(([, v]) => v));
    const r = await fetch(`/api/sessions/${sessionId}/stage-question?${qs}`, { cache: "no-store" });
    if (!r.ok) return;
    const d = await r.json();
    setOnStage(d.onStage);
    setQueue(d.queue);
    setIsHost(d.isHost);
  }, [sessionId, credsKey]);

  useEffect(() => {
    load();
    const id = setInterval(() => document.visibilityState === "visible" && load(), 4000);
    return () => clearInterval(id);
  }, [load]);

  const done = () => start(async () => { await answeredLive(sessionId, JSON.parse(credsKey)); await load(); });
  const send = (id: string | null) => start(async () => { await pushToStage(sessionId, id); await load(); });

  return (
    <aside className="flex h-full w-80 shrink-0 flex-col border-l border-slate-800 bg-slate-900 text-slate-200">
      <div className="border-b border-slate-800 p-4">
        <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">Next question</p>
        {onStage ? (
          <div className="mt-2 rounded-lg border border-indigo-500/60 bg-indigo-500/10 p-3">
            <p className="text-base leading-snug text-white">{onStage.body}</p>
            <p className="mt-2 text-xs text-slate-400">{onStage.name} · {onStage.votes} votes</p>
            <div className="mt-3 flex gap-2">
              <button onClick={done} disabled={pending} className="flex-1 rounded bg-green-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-green-500 disabled:opacity-50">
                Answered
              </button>
              {isHost && (
                <button onClick={() => send(null)} disabled={pending} className="rounded bg-slate-700 px-3 py-1.5 text-sm hover:bg-slate-600 disabled:opacity-50">
                  Skip
                </button>
              )}
            </div>
          </div>
        ) : (
          <p className="mt-2 text-sm text-slate-500">
            {isHost ? "Send a question to the speakers from the list below or the moderation console." : "The moderators will send questions here."}
          </p>
        )}
      </div>

      {isHost && (
        <div className="flex min-h-0 flex-1 flex-col">
          <div className="flex items-center justify-between px-4 pt-3 text-xs text-slate-400">
            <span>Top questions</span>
            {moderationUrl && <a href={moderationUrl} target="_blank" className="text-indigo-300 hover:text-white">Full console ↗</a>}
          </div>
          <div className="flex-1 space-y-2 overflow-y-auto p-3">
            {queue.length === 0 && <p className="text-sm text-slate-500">No approved questions yet.</p>}
            {queue.map((q) => (
              <div key={q.id} className="rounded-lg bg-slate-800 p-3 text-sm">
                <p>{q.body}</p>
                <div className="mt-2 flex items-center justify-between text-xs text-slate-400">
                  <span>▲ {q.votes} · {q.name}</span>
                  <button onClick={() => send(q.id)} disabled={pending} className="text-indigo-300 hover:text-white">Send to speakers</button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </aside>
  );
}
