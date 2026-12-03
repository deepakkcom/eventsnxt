import "server-only";
import Mux from "@mux/mux-node";

export const MUX_RTMP_URL = "rtmps://global-live.mux.com:443/app";

export function muxConfigured() {
  return Boolean(process.env.MUX_TOKEN_ID && process.env.MUX_TOKEN_SECRET);
}

function client() {
  if (!muxConfigured()) return null;
  // MUX_BASE_URL (read by the SDK) can point at a test server.
  return new Mux({ tokenId: process.env.MUX_TOKEN_ID, tokenSecret: process.env.MUX_TOKEN_SECRET });
}

/** Full RTMP address including the secret stream key. */
export function muxIngestUrl(streamKey: string) {
  return `${MUX_RTMP_URL}/${streamKey}`;
}

/**
 * Creates a Mux live stream for broadcast mode. Each broadcast is recorded as an
 * on-demand asset automatically, which is what replays play from.
 */
export async function createMuxLiveStream() {
  const mux = client();
  if (!mux) return null;
  const stream = await mux.video.liveStreams.create({
    playback_policies: ["public"],
    new_asset_settings: { playback_policies: ["public"] },
    latency_mode: "low",
    reconnect_window: 60,
  });
  return {
    id: stream.id,
    streamKey: stream.stream_key ?? "",
    playbackId: stream.playback_ids?.[0]?.id ?? "",
  };
}

/** The most recent recording of a live stream, ready to play, or null if there isn't one yet. */
export async function latestRecording(liveStreamId: string) {
  const mux = client();
  if (!mux) return null;
  const stream = await mux.video.liveStreams.retrieve(liveStreamId);
  const ids = [...(stream.recent_asset_ids ?? [])];
  if (stream.active_asset_id && !ids.includes(stream.active_asset_id)) ids.push(stream.active_asset_id);
  for (const id of ids.reverse()) {
    const asset = await mux.video.assets.retrieve(id);
    if (asset.status === "ready" && asset.playback_ids?.[0]?.id) {
      return { assetId: asset.id, playbackId: asset.playback_ids[0].id, durationSec: asset.duration ?? 0 };
    }
  }
  return null;
}

/** Deletes a recording so it stops costing storage. */
export async function deleteRecording(assetId: string) {
  const mux = client();
  if (!mux) return;
  try {
    await mux.video.assets.delete(assetId);
  } catch (err) {
    console.warn("[mux] delete asset", assetId, err);
  }
}
