"use client";

import { useState } from "react";
import { Track } from "livekit-client";
import {
  CarouselLayout,
  Chat,
  ConnectionStateToast,
  ControlBar,
  FocusLayout,
  FocusLayoutContainer,
  GridLayout,
  LayoutContextProvider,
  ParticipantTile,
  RoomAudioRenderer,
  isTrackReference,
  useCreateLayoutContext,
  useParticipants,
  useTracks,
} from "@livekit/components-react";
import { isPresenter } from "@/lib/stage";

/**
 * Stage for webinars, panels and keynotes: only hosts and speakers get video tiles.
 * Attendees are counted ("12 watching") and can chat, but don't take up space on stage.
 * A shared screen takes the main area with speakers in a strip beside it.
 */
export default function StageView() {
  const layoutContext = useCreateLayoutContext();
  const [showChat, setShowChat] = useState(false);

  const participants = useParticipants();
  const tracks = useTracks(
    [
      { source: Track.Source.Camera, withPlaceholder: true },
      { source: Track.Source.ScreenShare, withPlaceholder: false },
    ],
    { onlySubscribed: false },
  );

  const onStage = tracks.filter((t) => isPresenter(t.participant));
  const screenShare = onStage.find((t) => isTrackReference(t) && t.source === Track.Source.ScreenShare);
  const audience = participants.filter((p) => !isPresenter(p)).length;

  return (
    <LayoutContextProvider value={layoutContext} onWidgetChange={(w) => setShowChat(w.showChat)}>
      <div className="lk-video-conference" style={{ height: "100%" }}>
        <div className="lk-video-conference-inner" style={{ position: "relative" }}>
          <div className="pointer-events-none absolute left-3 top-3 z-10 rounded-full bg-black/60 px-3 py-1 text-xs text-white">
            {audience} watching
          </div>

          {onStage.length === 0 ? (
            <div className="flex flex-1 items-center justify-center text-slate-400">
              Waiting for the speakers to join…
            </div>
          ) : screenShare && isTrackReference(screenShare) ? (
            <div className="lk-focus-layout-wrapper">
              <FocusLayoutContainer>
                <CarouselLayout tracks={onStage.filter((t) => t !== screenShare)}>
                  <ParticipantTile />
                </CarouselLayout>
                <FocusLayout trackRef={screenShare} />
              </FocusLayoutContainer>
            </div>
          ) : (
            <div className="lk-grid-layout-wrapper">
              <GridLayout tracks={onStage}>
                <ParticipantTile />
              </GridLayout>
            </div>
          )}

          <ControlBar controls={{ chat: true }} />
        </div>
        <Chat style={{ display: showChat ? "grid" : "none" }} />
      </div>
      <RoomAudioRenderer />
      <ConnectionStateToast />
    </LayoutContextProvider>
  );
}
