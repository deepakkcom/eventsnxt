"use client";

import { useRef, useState, useTransition } from "react";
import { askQuestion } from "@/app/actions";
import KeynotePlayer from "./KeynotePlayer";

/** What broadcast attendees see: the live stream and a box to send questions to the speakers. */
export default function BroadcastViewer({
  sessionId,
  accessToken,
  playbackId,
  title,
  broadcasting,
}: {
  sessionId: string;
  accessToken: string;
  playbackId: string;
  title: string;
  broadcasting: boolean;
}) {
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const form = useRef<HTMLFormElement>(null);

  return (
    <main className="mx-auto grid max-w-6xl gap-4 p-4 lg:grid-cols-3">
      <div className="lg:col-span-2">
        <div className="relative">
          {/* Remount the player when the broadcast starts so it picks up the stream straight away. */}
          <KeynotePlayer key={broadcasting ? "live" : "idle"} playbackId={playbackId} title={title} />
          {!broadcasting && (
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/70 text-center text-slate-200">
              <div>
                <p className="text-lg font-semibold">The broadcast will start shortly</p>
                <p className="text-sm text-slate-400">This page updates by itself.</p>
              </div>
            </div>
          )}
        </div>
        <p className="mt-2 text-sm text-slate-400">The stream runs a few seconds behind the speakers.</p>
      </div>

      <form
        ref={form}
        className="rounded-xl border border-slate-800 bg-slate-900 p-4 text-slate-200"
        action={(fd) =>
          start(async () => {
            const r = await askQuestion(sessionId, accessToken, fd);
            setMsg(r.ok ? { ok: true, text: "Sent to the speakers." } : { ok: false, text: r.error });
            if (r.ok) form.current?.reset();
          })
        }
      >
        <label className="mb-2 block font-semibold">Ask the speakers a question</label>
        <textarea
          name="body"
          rows={4}
          maxLength={500}
          required
          className="w-full rounded-lg border border-slate-700 bg-slate-950 p-2 text-sm text-white outline-none focus:border-indigo-500"
          placeholder="Your question…"
        />
        <button disabled={pending} className="mt-2 w-full rounded-lg bg-indigo-600 py-2 text-sm font-medium text-white hover:bg-indigo-500 disabled:opacity-50">
          {pending ? "Sending…" : "Send question"}
        </button>
        {msg && <p className={`mt-2 text-sm ${msg.ok ? "text-green-400" : "text-red-400"}`}>{msg.text}</p>}
        <p className="mt-3 text-xs text-slate-500">Your name is shown to the speakers with your question.</p>
      </form>
    </main>
  );
}
