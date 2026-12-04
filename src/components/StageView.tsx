"use client";

import { useState, useTransition } from "react";
import {
  Chat,
  ConnectionStateToast,
  ControlBar,
  LayoutContextProvider,
  RoomAudioRenderer,
  useCreateLayoutContext,
  useLocalParticipant,
  useParticipants,
  useRoomInfo,
} from "@livekit/components-react";
import { isPresenter, roleFromMetadata } from "@/lib/stage";
import {
  layoutFromRoomMetadata,
  STAGE_LAYOUTS,
  type LayoutState,
  type StageLayout,
} from "@/lib/stage-layout";
import { setStageLayout } from "@/app/live-actions";
import StageTiles from "./StageTiles";

/**
 * Stage for webinars, panels and keynotes: only hosts and speakers get video tiles.
 * Attendees are counted ("12 watching") and can chat, but don't take up space on stage.
 * The host picks the layout for everyone (and the broadcast); others can pick their own view.
 */
export default function StageView({
  sessionId,
  initialLayout,
  canDirect = false,
}: {
  sessionId: string;
  initialLayout: LayoutState;
  /** Known from the page (host link + run_stage), so the layout bar shows before video connects. */
  canDirect?: boolean;
}) {
  const layoutContext = useCreateLayoutContext();
  const [showChat, setShowChat] = useState(false);

  const participants = useParticipants();
  const audience = participants.filter((p) => !isPresenter(p)).length;
  const presenters = participants.filter((p) => isPresenter(p));

  const { metadata } = useRoomInfo();
  const directed = layoutFromRoomMetadata(metadata) ?? initialLayout;
  const { localParticipant } = useLocalParticipant();
  const isHost =
    canDirect || roleFromMetadata(localParticipant.metadata) === "host";

  // Viewers can override the host's choice for their own screen only.
  const [own, setOwn] = useState<StageLayout | "follow">("follow");
  const view: LayoutState =
    isHost || own === "follow" ? directed : { layout: own, spotlight: null };

  return (
    <LayoutContextProvider
      value={layoutContext}
      onWidgetChange={(w) => setShowChat(w.showChat)}
    >
      <div className="lk-video-conference" style={{ height: "100%" }}>
        <div
          className="lk-video-conference-inner"
          style={{ position: "relative" }}
        >
          <div className="pointer-events-none absolute inset-x-2 top-2 z-10 flex items-start justify-between gap-2 sm:inset-x-3 sm:top-3">
            <div className="shrink-0 rounded-full bg-black/60 px-3 py-1 text-xs text-white">
              {audience} watching
            </div>
            <div className="pointer-events-auto min-w-0">
              {isHost ? (
                <HostLayoutBar
                  sessionId={sessionId}
                  current={directed}
                  presenters={presenters.map((p) => ({
                    id: p.identity,
                    name: p.name || p.identity,
                  }))}
                />
              ) : (
                <label className="flex items-center gap-1.5 rounded-full bg-black/60 px-3 py-1 text-xs text-white">
                  View
                  <select
                    aria-label="Choose your view"
                    value={own}
                    onChange={(e) =>
                      setOwn(e.target.value as StageLayout | "follow")
                    }
                    className="max-w-[10rem] truncate rounded bg-transparent text-xs text-white outline-none sm:max-w-none [&>option]:text-slate-900"
                  >
                    <option value="follow">
                      Host&apos;s choice ({STAGE_LAYOUTS[directed.layout].label}
                      )
                    </option>
                    <option value="speaker">Speaker focus</option>
                    <option value="grid">Grid</option>
                  </select>
                </label>
              )}
            </div>
          </div>

          <StageTiles layout={view.layout} spotlight={view.spotlight} />

          <ControlBar controls={{ chat: true }} />
        </div>
        {/* On phones and tablets the chat covers only the lower part of the stage (see .stage-chat in globals.css). */}
        <div className="stage-chat">
          <Chat style={{ display: showChat ? "grid" : "none" }} />
        </div>
      </div>
      <RoomAudioRenderer />
      <ConnectionStateToast />
    </LayoutContextProvider>
  );
}

/** Host/producer: layout for everyone on stage and in the broadcast. */
function HostLayoutBar({
  sessionId,
  current,
  presenters,
}: {
  sessionId: string;
  current: LayoutState;
  presenters: { id: string; name: string }[];
}) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [pickSpot, setPickSpot] = useState(false);

  function choose(layout: StageLayout, spotlight: string | null = null) {
    setError(null);
    setPickSpot(false);
    start(async () => {
      const r = await setStageLayout(sessionId, layout, spotlight);
      if (!r.ok) setError(r.error);
    });
  }

  const btn = (on: boolean) =>
    `whitespace-nowrap rounded-full px-2 py-1 text-[11px] font-medium sm:px-2.5 sm:text-xs ${on ? "bg-white text-slate-900" : "text-white hover:bg-white/15"}`;
  const spotName = presenters.find((p) => p.id === current.spotlight)?.name;

  return (
    <div className="relative flex flex-col items-end gap-1">
      <div
        className="flex items-center gap-0.5 rounded-full bg-black/70 p-0.5"
        title="Layout for everyone, including the broadcast"
      >
        <span className="hidden px-2 text-[11px] text-slate-300 sm:inline">
          Layout for all
        </span>
        <button
          disabled={pending}
          onClick={() => choose("speaker")}
          className={btn(current.layout === "speaker")}
          title={STAGE_LAYOUTS.speaker.help}
        >
          <span className="sm:hidden">Speaker</span>
          <span className="hidden sm:inline">Speaker focus</span>
        </button>
        <button
          disabled={pending}
          onClick={() => choose("grid")}
          className={btn(current.layout === "grid")}
          title={STAGE_LAYOUTS.grid.help}
        >
          Grid
        </button>
        <button
          disabled={pending}
          onClick={() => setPickSpot((v) => !v)}
          className={btn(current.layout === "spotlight")}
          title={STAGE_LAYOUTS.spotlight.help}
          aria-expanded={pickSpot}
        >
          Spotlight
          {current.layout === "spotlight" && spotName ? `: ${spotName}` : ""} ▾
        </button>
      </div>
      {pickSpot && (
        <div className="w-56 rounded-lg bg-slate-900 p-1 text-sm text-white shadow-xl ring-1 ring-white/10">
          <p className="px-2 py-1 text-[11px] text-slate-400">Show only…</p>
          {presenters.length === 0 && (
            <p className="px-2 py-1 text-xs text-slate-400">
              No speakers on stage yet
            </p>
          )}
          {presenters.map((p) => (
            <button
              key={p.id}
              onClick={() => choose("spotlight", p.id)}
              className="block w-full rounded px-2 py-1.5 text-left hover:bg-white/10"
            >
              {p.name}
            </button>
          ))}
        </div>
      )}
      {error && (
        <span className="rounded bg-red-600 px-2 py-0.5 text-xs text-white">
          {error}
        </span>
      )}
    </div>
  );
}
