"use client";

import { useEffect, useState } from "react";
import { leaveStage } from "@/app/live-actions";

/**
 * Shown to an attendee who is on stage: makes it obvious they're live and gives a clear way back.
 * Also returns them to the audience if the host takes them off stage.
 */
export default function GuestStageBar({ sessionId, accessToken, audienceHref }: { sessionId: string; accessToken: string; audienceHref: string }) {
  const [leaving, setLeaving] = useState(false);

  useEffect(() => {
    const id = setInterval(async () => {
      const r = await fetch(`/api/sessions/${sessionId}/qa?t=${encodeURIComponent(accessToken)}`, { cache: "no-store" });
      if (!r.ok) return;
      const d = await r.json();
      if (d.hand !== "invited") window.location.assign(`${audienceHref}&moved=1`);
    }, 5000);
    return () => clearInterval(id);
  }, [sessionId, accessToken, audienceHref]);

  async function leave() {
    setLeaving(true);
    await leaveStage(sessionId, accessToken);
    window.location.assign(`${audienceHref}&left=1`);
  }

  return (
    <div className="flex items-center justify-between gap-3 border-b border-green-700 bg-green-600/20 px-4 py-2 text-sm">
      <span className="flex items-center gap-2 font-medium text-green-300">
        <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-red-500" />
        You&apos;re on stage: everyone can see and hear you. Use the buttons at the bottom to mute or turn off your camera.
      </span>
      <button onClick={leave} disabled={leaving} className="shrink-0 rounded-lg bg-red-600 px-4 py-1.5 font-semibold text-white hover:bg-red-500 disabled:opacity-60">
        {leaving ? "Leaving…" : "Leave stage"}
      </button>
    </div>
  );
}
