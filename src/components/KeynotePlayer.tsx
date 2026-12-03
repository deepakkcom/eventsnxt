"use client";

import MuxPlayer from "@mux/mux-player-react";

/** HLS playback for large keynote audiences. Mux handles scale and keeps the recording. */
export default function KeynotePlayer({ playbackId, title }: { playbackId: string; title: string }) {
  return (
    <MuxPlayer
      playbackId={playbackId}
      streamType="ll-live"
      metadata={{ video_title: title }}
      autoPlay
      style={{ width: "100%", aspectRatio: "16 / 9" }}
    />
  );
}
