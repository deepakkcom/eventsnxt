"use client";

import { useCallback, useEffect, useState, useTransition } from "react";
import { answeredLive, pushToStage } from "@/app/qa-actions";
import { setHand, setPollStatus } from "@/app/live-actions";
import { PollResultsView, type PollData } from "./PollViews";
import { useReactions } from "./Reactions";

type Q = { id: string; body: string; name: string; votes: number };
type PollItem = { id: string; question: string; kind: string; status: "draft" | "open" | "closed" };
type Hand = { id: string; name: string; status: "raised" | "invited" };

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
  const [poll, setPoll] = useState<PollData | null>(null);
  const [pollList, setPollList] = useState<PollItem[]>([]);
  const [hands, setHands] = useState<Hand[]>([]);
  const [tab, setTab] = useState<"questions" | "polls" | "hands">("questions");
  const reactions = useReactions();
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
    setPoll(d.poll);
    setPollList(d.polls);
    setHands(d.hands);
    reactions?.report(d.reactions ?? {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sessionId, credsKey]);

  useEffect(() => {
    load();
    const id = setInterval(() => document.visibilityState === "visible" && load(), 4000);
    return () => clearInterval(id);
  }, [load]);

  const done = () => start(async () => { await answeredLive(sessionId, JSON.parse(credsKey)); await load(); });
  const send = (id: string | null) => start(async () => { await pushToStage(sessionId, id); await load(); });
  const pollAction = (id: string, status: "open" | "closed") =>
    start(async () => { await setPollStatus(sessionId, id, status, JSON.parse(credsKey)); await load(); });
  const handAction = (id: string, action: "invite" | "lower") =>
    start(async () => { await setHand(sessionId, id, action); await load(); });
  const raised = hands.filter((h) => h.status === "raised").length;

  return (
    <aside className="flex h-[40vh] w-full shrink-0 flex-col border-t border-slate-800 bg-slate-900 text-slate-200 lg:h-full lg:w-80 lg:border-l lg:border-t-0 phone-landscape:h-full phone-landscape:w-72 phone-landscape:border-l phone-landscape:border-t-0">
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
            {isHost ? "Send a question to the speakers from Top questions or the moderation console." : "The moderators will send questions here."}
          </p>
        )}
      </div>

      <div className="flex border-b border-slate-800 text-xs">
        {(isHost ? (["questions", "polls", "hands"] as const) : (["polls"] as const)).map((t) => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={`flex-1 px-2 py-2 font-medium ${(tab === t || (!isHost && t === "polls")) ? "border-b-2 border-indigo-400 text-white" : "text-slate-400 hover:text-slate-200"}`}
          >
            {t === "questions" ? "Top questions" : t === "polls" ? `Polls${poll?.status === "open" ? " •" : ""}` : `Hands${raised ? ` (${raised})` : ""}`}
          </button>
        ))}
      </div>

      <div className="min-h-0 flex-1 space-y-2 overflow-y-auto p-3 text-sm">
        {isHost && tab === "questions" && (
          <>
            {moderationUrl && <a href={moderationUrl} target="_blank" className="block text-right text-xs text-indigo-300 hover:text-white">Full console ↗</a>}
            {queue.length === 0 && <p className="text-slate-500">No approved questions yet.</p>}
            {queue.map((q) => (
              <div key={q.id} className="rounded-lg bg-slate-800 p-3">
                <p>{q.body}</p>
                <div className="mt-2 flex items-center justify-between text-xs text-slate-400">
                  <span>▲ {q.votes} · {q.name}</span>
                  <button onClick={() => send(q.id)} disabled={pending} className="text-indigo-300 hover:text-white">Send to speakers</button>
                </div>
              </div>
            ))}
          </>
        )}

        {(tab === "polls" || !isHost) && (
          <>
            {poll && (
              <div className="rounded-lg border border-slate-700 p-3">
                <p className="text-xs text-slate-400">{poll.status === "open" ? "Live now" : "Just closed"} · {poll.responses} responses</p>
                <p className="mb-2 font-medium">{poll.question}</p>
                <PollResultsView poll={poll} dark />
              </div>
            )}
            {pollList.length === 0 && <p className="text-slate-500">No polls prepared. Moderators create them in the console.</p>}
            {pollList.map((p) => (
              <div key={p.id} className="flex items-center justify-between gap-2 rounded-lg bg-slate-800 px-3 py-2">
                <span className="min-w-0 truncate" title={p.question}>{p.question}</span>
                {p.status === "open" ? (
                  <button onClick={() => pollAction(p.id, "closed")} disabled={pending} className="shrink-0 rounded bg-slate-600 px-2 py-0.5 text-xs">Close</button>
                ) : (
                  <button onClick={() => pollAction(p.id, "open")} disabled={pending} className="shrink-0 rounded bg-indigo-600 px-2 py-0.5 text-xs text-white">
                    {p.status === "closed" ? "Reopen" : "Launch"}
                  </button>
                )}
              </div>
            ))}
          </>
        )}

        {isHost && tab === "hands" && (
          <>
            {hands.length === 0 && <p className="text-slate-500">No raised hands. Attendees can raise a hand from their panel.</p>}
            {hands.map((h) => (
              <div key={h.id} className="flex items-center justify-between gap-2 rounded-lg bg-slate-800 px-3 py-2">
                <span>✋ {h.name}{h.status === "invited" && <span className="ml-1 text-xs text-green-400">on stage</span>}</span>
                <div className="flex gap-2 text-xs">
                  {h.status === "raised" && <button onClick={() => handAction(h.id, "invite")} disabled={pending} className="rounded bg-green-600 px-2 py-0.5 text-white">Bring on stage</button>}
                  <button onClick={() => handAction(h.id, "lower")} disabled={pending} className="text-slate-300 hover:text-white">{h.status === "invited" ? "Remove" : "Dismiss"}</button>
                </div>
              </div>
            ))}
          </>
        )}
      </div>
    </aside>
  );
}
