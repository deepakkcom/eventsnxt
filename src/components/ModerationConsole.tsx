"use client";

import { useCallback, useEffect, useMemo, useState, useTransition } from "react";
import { answerInText, mergeQuestion, pushToStage, setQuestionStatus } from "@/app/qa-actions";

type Item = {
  id: string;
  name: string;
  body: string;
  kind: "question" | "help";
  status: "pending" | "approved" | "answered" | "hidden";
  anonymous: boolean;
  votes: number;
  answerText: string | null;
  answeredBy: string | null;
  onStageAt: string | null;
  mergedIntoId: string | null;
  createdAt: string;
};

const time = (iso: string) => new Date(iso).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" });

/** Live Q&A moderation and help desk for one session. Refreshes every few seconds. */
export default function ModerationConsole({ sessionId }: { sessionId: string }) {
  const [items, setItems] = useState<Item[]>([]);
  const [caps, setCaps] = useState({ canModerate: false, canHelp: false, moderated: false });
  const [tab, setTab] = useState<"queue" | "answered" | "hidden" | "help">("queue");
  const [replyFor, setReplyFor] = useState<string | null>(null);
  const [mergeFor, setMergeFor] = useState<string | null>(null);
  const [text, setText] = useState("");
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const r = await fetch(`/api/sessions/${sessionId}/moderation`, { cache: "no-store" });
    if (!r.ok) return setError(r.status === 403 ? "Your role can't moderate this session." : "Couldn't load questions.");
    const d = await r.json();
    setItems(d.items);
    setCaps({ canModerate: d.canModerate, canHelp: d.canHelp, moderated: d.moderated });
    if (!d.canModerate && d.canHelp) setTab("help");
  }, [sessionId]);

  useEffect(() => {
    load();
    const id = setInterval(() => document.visibilityState === "visible" && load(), 4000);
    return () => clearInterval(id);
  }, [load]);

  const run = (fn: () => Promise<{ ok: boolean; error?: string }>) =>
    start(async () => {
      const r = await fn();
      setError(r.ok ? null : (r.error ?? "Something went wrong"));
      setReplyFor(null);
      setMergeFor(null);
      setText("");
      await load();
    });

  const q = useMemo(() => items.filter((i) => i.kind === "question"), [items]);
  const pendingQ = q.filter((i) => i.status === "pending").sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  const approved = q.filter((i) => i.status === "approved").sort((a, b) => b.votes - a.votes);
  const answered = q.filter((i) => i.status === "answered");
  const hidden = q.filter((i) => i.status === "hidden");
  const help = items.filter((i) => i.kind === "help");
  const helpOpen = help.filter((h) => !h.answerText).length;
  const onStage = approved.find((i) => i.onStageAt);

  // Plain render helpers (not components) so typing doesn't remount the textarea.
  const reply = (item: Item, label: string) =>
    replyFor === item.id ? (
      <div className="mt-2 space-y-2">
        <textarea value={text} onChange={(e) => setText(e.target.value)} rows={2} autoFocus className="input" placeholder={label} />
        <div className="flex gap-2">
          <button onClick={() => run(() => answerInText(sessionId, item.id, text))} disabled={pending || !text.trim()} className="btn-primary py-1">Send</button>
          <button onClick={() => setReplyFor(null)} className="btn-secondary py-1">Cancel</button>
        </div>
      </div>
    ) : null;

  const card = (item: Item, children?: React.ReactNode) => (
    <div key={item.id} className={`rounded-lg border p-3 text-sm ${item.onStageAt ? "border-indigo-400 bg-indigo-50" : "border-slate-200 bg-white"}`}>
      <div className="flex items-start justify-between gap-3">
        <p className="whitespace-pre-wrap">{item.body}</p>
        {item.kind === "question" && <span className="shrink-0 rounded bg-slate-100 px-2 py-0.5 text-xs font-semibold">▲ {item.votes}</span>}
      </div>
      <p className="mt-1 text-xs text-slate-500">
        {item.name}{item.anonymous && " (shown as Anonymous)"} · {time(item.createdAt)}
        {item.onStageAt && <span className="ml-2 font-semibold text-indigo-700">With the speakers now</span>}
      </p>
      {item.answerText && <p className="mt-2 border-l-2 border-green-500 pl-2 text-slate-700">{item.answerText}<span className="text-xs text-slate-400"> · {item.answeredBy}</span></p>}
      {children}
    </div>
  );

  const btn = "rounded px-2 py-1 text-xs font-medium disabled:opacity-50";

  return (
    <div className="space-y-4">
      {error && <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
      <div className="flex flex-wrap gap-2">
        {caps.canModerate && (
          <>
            <TabBtn on={tab === "queue"} onClick={() => setTab("queue")}>Live queue ({pendingQ.length + approved.length})</TabBtn>
            <TabBtn on={tab === "answered"} onClick={() => setTab("answered")}>Answered ({answered.length})</TabBtn>
            <TabBtn on={tab === "hidden"} onClick={() => setTab("hidden")}>Hidden ({hidden.length})</TabBtn>
          </>
        )}
        {caps.canHelp && <TabBtn on={tab === "help"} onClick={() => setTab("help")}>Help desk {helpOpen > 0 && <span className="ml-1 rounded-full bg-red-500 px-1.5 text-xs text-white">{helpOpen}</span>}</TabBtn>}
      </div>

      {tab === "queue" && caps.canModerate && (
        <div className="grid gap-4 lg:grid-cols-2">
          <section>
            <h2 className="mb-2 font-semibold">
              To review ({pendingQ.length})
              {!caps.moderated && <span className="ml-2 text-xs font-normal text-slate-500">Your plan shows questions immediately; hide any that aren&apos;t suitable.</span>}
            </h2>
            <div className="space-y-2">
              {pendingQ.length === 0 && <p className="text-sm text-slate-500">Nothing waiting.</p>}
              {pendingQ.map((i) => card(i, <>
                  <div className="mt-2 flex flex-wrap gap-1">
                    <button onClick={() => run(() => setQuestionStatus(sessionId, i.id, "approved"))} disabled={pending} className={`${btn} bg-green-600 text-white`}>Approve</button>
                    <button onClick={() => run(() => pushToStage(sessionId, i.id))} disabled={pending} className={`${btn} bg-indigo-600 text-white`}>Approve + send to speakers</button>
                    <button onClick={() => { setReplyFor(i.id); setText(""); }} className={`${btn} bg-slate-100`}>Answer in text</button>
                    <button onClick={() => setMergeFor(mergeFor === i.id ? null : i.id)} className={`${btn} bg-slate-100`}>Duplicate of…</button>
                    <button onClick={() => run(() => setQuestionStatus(sessionId, i.id, "hidden"))} disabled={pending} className={`${btn} bg-slate-100 text-red-600`}>Hide</button>
                  </div>
                  {reply(i, "Your answer (shown to everyone)")}
                  {mergeFor === i.id && <MergePicker targets={approved} onPick={(to) => run(() => mergeQuestion(sessionId, i.id, to))} />}
                </>))}
            </div>
          </section>
          <section>
            <h2 className="mb-2 font-semibold">Approved, most votes first ({approved.length})</h2>
            {onStage && (
              <div className="mb-2 flex items-center justify-between rounded-lg bg-indigo-600 px-3 py-2 text-sm text-white">
                <span>Speakers have a question on screen</span>
                <button onClick={() => run(() => pushToStage(sessionId, null))} className="text-xs underline">Take it back</button>
              </div>
            )}
            <div className="space-y-2">
              {approved.length === 0 && <p className="text-sm text-slate-500">No approved questions yet.</p>}
              {approved.map((i) => card(i, <>
                  <div className="mt-2 flex flex-wrap gap-1">
                    {!i.onStageAt && <button onClick={() => run(() => pushToStage(sessionId, i.id))} disabled={pending} className={`${btn} bg-indigo-600 text-white`}>Send to speakers</button>}
                    <button onClick={() => { setReplyFor(i.id); setText(""); }} className={`${btn} bg-slate-100`}>Answer in text</button>
                    <button onClick={() => setMergeFor(mergeFor === i.id ? null : i.id)} className={`${btn} bg-slate-100`}>Duplicate of…</button>
                    <button onClick={() => run(() => setQuestionStatus(sessionId, i.id, "hidden"))} disabled={pending} className={`${btn} bg-slate-100 text-red-600`}>Hide</button>
                  </div>
                  {reply(i, "Your answer (shown to everyone)")}
                  {mergeFor === i.id && <MergePicker targets={approved.filter((t) => t.id !== i.id)} onPick={(to) => run(() => mergeQuestion(sessionId, i.id, to))} />}
                </>))}
            </div>
          </section>
        </div>
      )}

      {tab === "answered" && (
        <div className="space-y-2">
          {answered.length === 0 && <p className="text-sm text-slate-500">Nothing answered yet.</p>}
          {answered.map((i) => card(i))}
        </div>
      )}

      {tab === "hidden" && (
        <div className="space-y-2">
          {hidden.length === 0 && <p className="text-sm text-slate-500">Nothing hidden.</p>}
          {hidden.map((i) => card(i, <>
              <p className="mt-1 text-xs text-slate-400">{i.mergedIntoId ? "Merged into another question" : "Hidden by a moderator"}</p>
              {!i.mergedIntoId && <button onClick={() => run(() => setQuestionStatus(sessionId, i.id, "approved"))} disabled={pending} className={`${btn} mt-2 bg-slate-100`}>Restore</button>}
            </>))}
        </div>
      )}

      {tab === "help" && (
        <div className="space-y-2">
          {help.length === 0 && <p className="text-sm text-slate-500">No help requests.</p>}
          {[...help].sort((a, b) => Number(Boolean(a.answerText)) - Number(Boolean(b.answerText))).map((i) => card(i, <>
              {!i.answerText && (
                <>
                  <button onClick={() => { setReplyFor(i.id); setText(""); }} className={`${btn} mt-2 bg-indigo-600 text-white`}>Reply</button>
                  {reply(i, "Your reply (only this attendee sees it)")}
                </>
              )}
            </>))}
        </div>
      )}
    </div>
  );
}

function TabBtn({ on, onClick, children }: { on: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button onClick={onClick} className={`rounded-lg px-3 py-1.5 text-sm font-medium ${on ? "bg-slate-900 text-white" : "bg-white text-slate-700 ring-1 ring-slate-200 hover:bg-slate-50"}`}>
      {children}
    </button>
  );
}

function MergePicker({ targets, onPick }: { targets: Item[]; onPick: (id: string) => void }) {
  if (targets.length === 0) return <p className="mt-2 text-xs text-slate-500">No approved questions to merge into yet.</p>;
  return (
    <div className="mt-2 space-y-1 rounded-lg bg-slate-50 p-2">
      <p className="text-xs text-slate-500">Merge into (votes are combined):</p>
      {targets.slice(0, 15).map((t) => (
        <button key={t.id} onClick={() => onPick(t.id)} className="block w-full rounded px-2 py-1 text-left text-xs hover:bg-white">
          ▲ {t.votes} · {t.body.slice(0, 90)}
        </button>
      ))}
    </div>
  );
}
