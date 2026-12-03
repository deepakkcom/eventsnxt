import "server-only";
import Mux from "@mux/mux-node";

export const MUX_RTMP_URL = "rtmps://global-live.mux.com:443/app";

function client() {
  const tokenId = process.env.MUX_TOKEN_ID;
  const tokenSecret = process.env.MUX_TOKEN_SECRET;
  if (!tokenId || !tokenSecret) return null;
  return new Mux({ tokenId, tokenSecret });
}

/**
 * Creates a Mux live stream (HLS broadcast) for keynotes.
 * Recordings are kept automatically as on-demand assets for replays.
 */
export async function createMuxLiveStream() {
  const mux = client();
  if (!mux) return null;
  const stream = await mux.video.liveStreams.create({
    playback_policies: ["public"],
    new_asset_settings: { playback_policies: ["public"] },
    latency_mode: "low",
  });
  return {
    id: stream.id,
    streamKey: stream.stream_key ?? "",
    playbackId: stream.playback_ids?.[0]?.id ?? "",
  };
}
