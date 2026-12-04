"use client";

import { useEffect, useState } from "react";
import { Track } from "livekit-client";
import {
  CarouselLayout,
  FocusLayout,
  FocusLayoutContainer,
  GridLayout,
  ParticipantTile,
  isTrackReference,
  useSpeakingParticipants,
  useTracks,
  type TrackReferenceOrPlaceholder,
} from "@livekit/components-react";
import { isPresenter } from "@/lib/stage";
import type { StageLayout } from "@/lib/stage-layout";

/**
 * The speakers' video area in one of three layouts. Used on the stage and on the
 * broadcast page, so viewers of both see the same thing.
 * - speaker: whoever spoke last is large, the others in a strip
 * - grid: everyone the same size
 * - spotlight: only the chosen person (falls back to speaker focus if they're not here)
 * A shared screen always takes the main area.
 */
export default function StageTiles({ layout, spotlight }: { layout: StageLayout; spotlight: string | null }) {
  const tracks = useTracks(
    [
      { source: Track.Source.Camera, withPlaceholder: true },
      { source: Track.Source.ScreenShare, withPlaceholder: false },
    ],
    { onlySubscribed: false },
  );
  const onStage = tracks.filter((t) => isPresenter(t.participant));

  // Remember the last presenter who spoke, so focus doesn't flicker during pauses.
  const speaking = useSpeakingParticipants();
  const [focusId, setFocusId] = useState<string | null>(null);
  useEffect(() => {
    const s = speaking.find((p) => isPresenter(p));
    if (s && s.identity !== focusId) setFocusId(s.identity);
  }, [speaking, focusId]);

  const spotlightHere = layout === "spotlight" && spotlight && onStage.some((t) => t.participant.identity === spotlight);
  const effective: StageLayout = layout === "spotlight" && !spotlightHere ? "speaker" : layout;
  const shown = effective === "spotlight" ? onStage.filter((t) => t.participant.identity === spotlight) : onStage;

  if (shown.length === 0) {
    return <div className="flex flex-1 items-center justify-center text-slate-400">Waiting for the speakers to join…</div>;
  }

  const screen = shown.find((t) => isTrackReference(t) && t.source === Track.Source.ScreenShare);
  if (screen && isTrackReference(screen)) {
    return <Focus main={screen} others={shown.filter((t) => t !== screen)} />;
  }

  const cameras = shown.filter((t) => t.source === Track.Source.Camera);
  if (effective === "speaker" && cameras.length > 1) {
    const main = cameras.find((t) => t.participant.identity === focusId) ?? cameras[0];
    if (isTrackReference(main)) return <Focus main={main} others={cameras.filter((t) => t !== main)} />;
  }

  return (
    <div className="lk-grid-layout-wrapper">
      <GridLayout tracks={cameras}>
        <ParticipantTile />
      </GridLayout>
    </div>
  );
}

function Focus({ main, others }: { main: TrackReferenceOrPlaceholder; others: TrackReferenceOrPlaceholder[] }) {
  if (!isTrackReference(main)) return null;
  if (others.length === 0) {
    return (
      <div className="lk-grid-layout-wrapper">
        <GridLayout tracks={[main]}>
          <ParticipantTile />
        </GridLayout>
      </div>
    );
  }
  return (
    <div className="lk-focus-layout-wrapper">
      <FocusLayoutContainer>
        <CarouselLayout tracks={others}>
          <ParticipantTile />
        </CarouselLayout>
        <FocusLayout trackRef={main} />
      </FocusLayoutContainer>
    </div>
  );
}
