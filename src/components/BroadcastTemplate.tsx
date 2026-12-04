"use client";

import { useEffect } from "react";
import { LiveKitRoom, RoomAudioRenderer, useRoomInfo } from "@livekit/components-react";
import "@livekit/components-styles";
import { layoutFromRoomMetadata, type LayoutState } from "@/lib/stage-layout";
import StageTiles from "./StageTiles";

/**
 * What the broadcast (and its recording) shows. LiveKit's recorder opens this page with
 * ?url=&token=, and records it once we print START_RECORDING (LiveKit's template protocol).
 * It follows the host's layout live through room metadata.
 */
export default function BroadcastTemplate({ url, token, initialLayout }: { url: string; token: string; initialLayout: LayoutState }) {
  return (
    <LiveKitRoom
      serverUrl={url}
      token={token}
      connect
      audio={false}
      video={false}
      data-lk-theme="default"
      style={{ height: "100vh", width: "100vw", background: "#020617" }}
      onConnected={() => setTimeout(() => console.log("START_RECORDING"), 1500)}
      onDisconnected={() => console.log("END_RECORDING")}
    >
      <Stage initialLayout={initialLayout} />
      <RoomAudioRenderer />
    </LiveKitRoom>
  );
}

function Stage({ initialLayout }: { initialLayout: LayoutState }) {
  const { metadata } = useRoomInfo();
  const view = layoutFromRoomMetadata(metadata) ?? initialLayout;
  useEffect(() => {
    document.body.style.margin = "0";
    document.body.style.overflow = "hidden";
  }, []);
  return (
    <div className="lk-video-conference" style={{ height: "100%" }}>
      <div className="lk-video-conference-inner" style={{ position: "relative" }}>
        <StageTiles layout={view.layout} spotlight={view.spotlight} />
      </div>
    </div>
  );
}
