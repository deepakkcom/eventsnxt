"use client";

import { useEffect, useState } from "react";
import { LiveKitRoom, VideoConference } from "@livekit/components-react";
import StageView from "./StageView";
import "@livekit/components-styles";

type Props = {
  sessionId: string;
  roomId: string;
  creds: { t?: string; speaker?: string; host?: string };
  askName: boolean;
  /** "stage" for webinars, panels and keynotes (speakers only); "room" for breakouts (everyone). */
  layout?: "stage" | "room";
};

/** Joins a LiveKit room. Hosts/speakers get mic, camera and screen share; stage attendees watch and chat. */
export default function LiveStage({ sessionId, roomId, creds, askName, layout = "room" }: Props) {
  const [displayName, setDisplayName] = useState("");
  const [ready, setReady] = useState(!askName);
  const [conn, setConn] = useState<{ token: string; url: string } | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!ready) return;
    let cancelled = false;
    setConn(null);
    setError(null);
    fetch("/api/livekit/token", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ sessionId, roomId, displayName, ...creds }),
    })
      .then(async (r) => {
        const data = await r.json();
        if (!r.ok) throw new Error(data.error ?? "Could not join");
        if (!cancelled) setConn({ token: data.token, url: data.url });
      })
      .catch((e: Error) => !cancelled && setError(e.message));
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, roomId]);

  if (!ready) {
    return (
      <form
        className="card mx-auto mt-16 max-w-sm space-y-3"
        onSubmit={(e) => {
          e.preventDefault();
          if (displayName.trim()) setReady(true);
        }}
      >
        <label className="label">Your name as shown on stage</label>
        <input className="input" value={displayName} onChange={(e) => setDisplayName(e.target.value)} autoFocus />
        <button className="btn-primary w-full">Enter</button>
      </form>
    );
  }

  if (error) return <p className="m-8 rounded-lg bg-red-50 p-4 text-red-700">{error}</p>;
  if (!conn) return <p className="m-8 text-slate-400">Connecting…</p>;

  return (
    <LiveKitRoom
      serverUrl={conn.url}
      token={conn.token}
      connect
      video={false}
      audio={false}
      data-lk-theme="default"
      style={{ height: "100%" }}
    >
      {layout === "stage" ? <StageView /> : <VideoConference />}
    </LiveKitRoom>
  );
}
