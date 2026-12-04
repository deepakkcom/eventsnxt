"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { startBroadcast, stopBroadcast } from "@/app/actions";

/** Host-only: start or stop sending the stage to broadcast viewers. */
export default function BroadcastControls({ sessionId, broadcasting, alsoTo = [] }: { sessionId: string; broadcasting: boolean; alsoTo?: string[] }) {
  const also = alsoTo.length ? ` and ${alsoTo.join(", ")}` : "";
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const router = useRouter();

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
    <div className="flex items-center gap-3">
      {error && <span className="text-xs text-red-300">{error}</span>}
      {broadcasting ? (
        <>
          <span className="flex items-center gap-1.5 text-xs font-semibold text-red-400">
            <span className="h-2 w-2 animate-pulse rounded-full bg-red-500" /> Broadcasting to viewers{also}
          </span>
          <button
            disabled={pending}
            onClick={() => run(() => stopBroadcast(sessionId), "Stop the broadcast for all viewers?")}
            className="rounded bg-slate-700 px-3 py-1 text-xs font-medium text-white hover:bg-slate-600 disabled:opacity-50"
          >
            {pending ? "Stopping…" : "Stop broadcast"}
          </button>
        </>
      ) : (
        <button
          disabled={pending}
          title={alsoTo.length ? `Also streams to ${alsoTo.join(", ")}` : undefined}
          onClick={() => run(() => startBroadcast(sessionId))}
          className="rounded bg-red-600 px-3 py-1 text-xs font-semibold text-white hover:bg-red-500 disabled:opacity-50"
        >
          {pending ? "Starting…" : alsoTo.length ? `Start broadcast (+ ${alsoTo.join(", ")})` : "Start broadcast"}
        </button>
      )}
    </div>
  );
}
