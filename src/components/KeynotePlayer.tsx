"use client";

import MuxPlayer from "@mux/mux-player-react";

/** HLS playback for large keynote audiences. Mux handles scale and keeps the recording. */
export default function KeynotePlayer({
  playbackId,
  title,
  onDemand = false,
}: {
  playbackId: string;
  title: string;
  onDemand?: boolean;
}) {
  return (
    <MuxPlayer
      playbackId={playbackId}
      streamType={onDemand ? "on-demand" : "ll-live"}
      metadata={{ video_title: title }}
      autoPlay={!onDemand}
      style={{ width: "100%", aspectRatio: "16 / 9" }}
    />
  );
}
