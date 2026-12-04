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

/**
 * A short, safe explanation of a Mux API error for organisers (no secrets), e.g.
 * "Mux said: 401 unauthorized". The full error goes to the server log.
 */
export function muxErrorText(err: unknown, forAdmin = true) {
  const e = err as { status?: number; message?: string; error?: { error?: { messages?: string[]; type?: string } } };
  const detail = e?.error?.error?.messages?.join(" ") || e?.error?.error?.type || e?.message || "unknown error";
  // Customers only need to know it's on our side; the platform admin gets Mux's reason and a fix.
  if (!forAdmin) return "Our video service couldn't do this right now. Please try again shortly or contact EventsNxt support.";
  if (/free plan/i.test(detail)) {
    return `Mux said: ${detail}. Add a payment card in the Mux dashboard (Billing) to move to Pay as you go; live streams then work.`;
  }
  const hint =
    e?.status === 401
      ? " Check MUX_TOKEN_ID and MUX_TOKEN_SECRET in Render."
      : e?.status === 403
        ? " The Mux access token needs Mux Video Read and Write permission, and live streaming may need a paid Mux plan."
        : "";
  return `Mux said: ${e?.status ?? ""} ${detail}`.replace(/\s+/g, " ").trim().slice(0, 240) + (hint ? `.${hint}` : "");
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

/** The recording Mux is currently writing for a live stream (also during its reconnect window). */
export async function activeAssetId(liveStreamId: string) {
  const mux = client();
  if (!mux) return null;
  try {
    const stream = await mux.video.liveStreams.retrieve(liveStreamId);
    return stream.active_asset_id ?? null;
  } catch (err) {
    console.warn("[mux] active asset", err);
    return null;
  }
}

/** The most recent recording of a live stream, ready to play, or null if there isn't one yet. Skips `exclude` (test broadcasts). */
export async function latestRecording(liveStreamId: string, exclude: string[] = []) {
  const mux = client();
  if (!mux) return null;
  const stream = await mux.video.liveStreams.retrieve(liveStreamId);
  const ids = [...(stream.recent_asset_ids ?? [])];
  if (stream.active_asset_id && !ids.includes(stream.active_asset_id)) ids.push(stream.active_asset_id);
  for (const id of ids.reverse().filter((x) => !exclude.includes(x))) {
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

/* ---------- "Also stream to" (Mux simulcast) ---------- */

/** Mux allows up to 6 simulcast targets per live stream. */
export const MAX_SIMULCAST_TARGETS = 6;

/**
 * Adds another platform that receives a copy of the broadcast. Mux only accepts this
 * while the live stream is idle, so it's set up before the broadcast starts.
 */
export async function addSimulcastTarget(liveStreamId: string, url: string, streamKey: string, passthrough: string) {
  const mux = client();
  if (!mux) throw new Error("Mux is not configured");
  const t = await mux.video.liveStreams.createSimulcastTarget(liveStreamId, { url, stream_key: streamKey, passthrough });
  return t.id;
}

export async function removeSimulcastTarget(liveStreamId: string, targetId: string) {
  const mux = client();
  if (!mux) return;
  await mux.video.liveStreams.deleteSimulcastTarget(liveStreamId, targetId);
}

/** Status of each simulcast target (idle, starting, broadcasting, errored), keyed by Mux target id. */
export async function simulcastStatuses(liveStreamId: string): Promise<Record<string, string>> {
  const mux = client();
  if (!mux) return {};
  try {
    const stream = await mux.video.liveStreams.retrieve(liveStreamId);
    return Object.fromEntries((stream.simulcast_targets ?? []).map((t) => [t.id, t.status]));
  } catch (err) {
    console.warn("[mux] simulcast status", err);
    return {};
  }
}
