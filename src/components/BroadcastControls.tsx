"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { goLiveFromTest, startBroadcast, stopBroadcast } from "@/app/actions";
import KeynotePlayer from "@/components/KeynotePlayer";

const btn = "rounded px-3 py-1 text-xs font-medium disabled:opacity-50";

/**
 * Host-only: test, start and stop the broadcast, and preview what viewers (and other
 * platforms) receive. A test broadcast is hidden from attendees.
 */
export default function BroadcastControls({
  sessionId,
  broadcasting,
  test,
  eventLive,
  playbackId,
  alsoTo = [],
}: {
  sessionId: string;
  broadcasting: boolean;
  test: boolean;
  eventLive: boolean;
  playbackId: string;
  alsoTo?: string[];
}) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [preview, setPreview] = useState(false);
  const router = useRouter();
  const platforms = alsoTo.join(", ");
  const lockNote = alsoTo.length
    ? `\n\nIt also goes to ${platforms}. Platforms can't be added or removed until you stop.`
    : "";

  function run(fn: () => Promise<{ ok: boolean; error?: string }>, confirmText?: string) {
    if (confirmText && !window.confirm(confirmText)) return;
    setError(null);
    start(async () => {
      const r = await fn();
      if (!r.ok) setError(r.error ?? "Something went wrong");
      router.refresh();
    });
  }

  return (
    <div className="flex flex-wrap items-center justify-end gap-2">
      {error && <span className="text-xs text-red-300">{error}</span>}
      {broadcasting && test && (
        <>
          <span className="flex items-center gap-1.5 text-xs font-semibold text-amber-300">
            <span className="h-2 w-2 animate-pulse rounded-full bg-amber-400" />
            Test broadcast: attendees can&apos;t see it{alsoTo.length ? `; it also goes to ${platforms}` : ""}
          </span>
          <button disabled={pending} onClick={() => setPreview((v) => !v)} className={`${btn} bg-slate-700 text-white hover:bg-slate-600`}>
            {preview ? "Hide preview" : "Preview"}
          </button>
          <button
            disabled={pending || !eventLive}
            title={eventLive ? undefined : "Click Go live on the event first"}
            onClick={() => run(() => goLiveFromTest(sessionId), "Go live? Attendees will start seeing the broadcast now.")}
            className={`${btn} bg-red-600 font-semibold text-white hover:bg-red-500`}
          >
            Go live now
          </button>
          <button disabled={pending} onClick={() => run(() => stopBroadcast(sessionId))} className={`${btn} bg-slate-700 text-white hover:bg-slate-600`}>
            {pending ? "Stopping…" : "End test"}
          </button>
        </>
      )}
      {broadcasting && !test && (
        <>
          <span className="flex items-center gap-1.5 text-xs font-semibold text-red-400">
            <span className="h-2 w-2 animate-pulse rounded-full bg-red-500" /> Broadcasting to viewers{alsoTo.length ? ` and ${platforms}` : ""}
          </span>
          <button disabled={pending} onClick={() => setPreview((v) => !v)} className={`${btn} bg-slate-700 text-white hover:bg-slate-600`}>
            {preview ? "Hide preview" : "Preview"}
          </button>
          <button
            disabled={pending}
            onClick={() => run(() => stopBroadcast(sessionId), "Stop the broadcast for all viewers?")}
            className={`${btn} bg-slate-700 text-white hover:bg-slate-600`}
          >
            {pending ? "Stopping…" : "Stop broadcast"}
          </button>
        </>
      )}
      {!broadcasting && (
        <>
          <button
            disabled={pending}
            title="Check the picture and sound before going live. Attendees won't see it."
            onClick={() =>
              run(
                () => startBroadcast(sessionId, true),
                `Start a test broadcast? Attendees won't see it; you can preview it here.${
                  alsoTo.length
                    ? `\n\n${platforms} will receive it too. To keep it private there, turn off auto-start on YouTube and don't press Go live on LinkedIn or Facebook.`
                    : ""
                }${lockNote ? "\n\nPlatforms can't be added or removed until you end the test." : ""}`,
              )
            }
            className={`${btn} border border-slate-600 text-slate-200 hover:bg-slate-800`}
          >
            {pending ? "Starting…" : "Test broadcast"}
          </button>
          <button
            disabled={pending}
            title={eventLive ? undefined : "Click Go live on the event first"}
            onClick={() => run(() => startBroadcast(sessionId), `Start the broadcast? Attendees will see it now.${lockNote}`)}
            className={`${btn} bg-red-600 font-semibold text-white hover:bg-red-500`}
          >
            {pending ? "Starting…" : alsoTo.length ? `Start broadcast (+ ${platforms})` : "Start broadcast"}
          </button>
        </>
      )}
      {broadcasting && preview && (
        <div className="fixed bottom-4 left-4 z-50 w-80 overflow-hidden rounded-lg border border-slate-700 bg-black shadow-2xl">
          <div className="flex items-center justify-between bg-slate-900 px-2 py-1 text-[11px] text-slate-300">
            <span>What viewers see (a few seconds behind; muted)</span>
            <button onClick={() => setPreview(false)} aria-label="Close preview" className="px-1 text-slate-400 hover:text-white">
              ✕
            </button>
          </div>
          <KeynotePlayer playbackId={playbackId} title="Preview" muted />
        </div>
      )}
    </div>
  );
}
