"use client";

import { useEffect, useState } from "react";
import { LiveKitRoom, PreJoin, VideoConference, type LocalUserChoices } from "@livekit/components-react";
import { DisconnectReason } from "livekit-client";
import { leaveStage } from "@/app/live-actions";
import GuestStageBar from "./GuestStageBar";
import StageView from "./StageView";
import type { LayoutState } from "@/lib/stage-layout";
import "@livekit/components-styles";

type Props = {
  sessionId: string;
  roomId: string;
  creds: { t?: string; speaker?: string; host?: string };
  askName: boolean;
  /** "stage" for webinars, panels and keynotes (speakers only); "room" for breakouts (everyone). */
  layout?: "stage" | "room";
  /** An attendee brought on stage: preview camera/mic first; return to the audience if removed. */
  guest?: { audienceHref: string };
  /** The host's saved stage layout (live changes arrive through the room). */
  stageLayout?: LayoutState;
};

/** Joins a LiveKit room. Hosts/speakers get mic, camera and screen share; stage attendees watch and chat. */
export default function LiveStage({ sessionId, roomId, creds, askName, layout = "room", guest, stageLayout }: Props) {
  const [choices, setChoices] = useState<LocalUserChoices | null>(null);
  const [displayName, setDisplayName] = useState("");
  const [ready, setReady] = useState(!askName && !guest);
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

  if (guest && !ready) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-3 p-6 text-slate-200 [&_#username]:hidden [&_label[for=username]]:hidden" data-lk-theme="default">
        <h2 className="text-xl font-semibold text-white">Check your camera and microphone</h2>
        <p className="text-sm text-slate-400">You&apos;ll join the stage with these settings. You can mute or turn off your camera at any time.</p>
        <div className="w-full max-w-md">
          <PreJoin
            joinLabel="Join the stage"
            defaults={{ username: "guest", videoEnabled: true, audioEnabled: true }}
            persistUserChoices={false}
            onSubmit={(v) => {
              setChoices(v);
              setReady(true);
            }}
          />
        </div>
        <p className="max-w-md text-center text-xs text-slate-500">
          If your browser or antivirus (such as Kaspersky or Norton) asks whether this site can use your camera or microphone, choose
          Allow.{" "}
          <a href="/help/camera-microphone" target="_blank" className="text-indigo-300 underline">
            Camera trouble?
          </a>
          <span className="mt-1 block sm:hidden">📱 On a phone? Turn on auto-rotate and hold it sideways for a fuller picture.</span>
        </p>
        <button
          onClick={async () => {
            if (creds.t) await leaveStage(sessionId, creds.t);
            window.location.assign(guest.audienceHref);
          }}
          className="text-sm text-slate-400 underline hover:text-white"
        >
          Not now, back to the audience
        </button>
      </div>
    );
  }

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
        {/* Shown on phones only: an upright phone camera leaves dark bars on the stage. */}
        <p className="text-xs text-slate-500 sm:hidden">📱 On a phone? Turn on auto-rotate and hold it sideways for a fuller picture.</p>
      </form>
    );
  }

  if (error) return <p className="m-8 rounded-lg bg-red-50 p-4 text-red-700">{error}</p>;
  if (!conn) return <p className="m-8 text-slate-400">Connecting…</p>;

  const room = (
    <LiveKitRoom
      serverUrl={conn.url}
      token={conn.token}
      connect
      video={choices ? (choices.videoEnabled ? { deviceId: choices.videoDeviceId } : false) : false}
      audio={choices ? (choices.audioEnabled ? { deviceId: choices.audioDeviceId } : false) : false}
      onDisconnected={(reason) => {
        if (guest && reason === DisconnectReason.PARTICIPANT_REMOVED) window.location.assign(`${guest.audienceHref}&moved=1`);
      }}
      data-lk-theme="default"
      style={{ height: "100%" }}
    >
      {layout === "stage" ? (
          <StageView sessionId={sessionId} initialLayout={stageLayout ?? { layout: "speaker", spotlight: null }} canDirect={Boolean(creds.host)} />
        ) : (
          <VideoConference />
        )}
    </LiveKitRoom>
  );

  // Guests only see the "you're on stage" bar once they've actually joined.
  if (guest && creds.t) {
    return (
      <div className="flex h-full flex-col">
        <GuestStageBar sessionId={sessionId} accessToken={creds.t} audienceHref={guest.audienceHref} />
        <div className="min-h-0 flex-1">{room}</div>
      </div>
    );
  }
  return room;
}
