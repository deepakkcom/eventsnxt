import "server-only";
import type { LayoutState, StageLayout } from "@/lib/stage-layout";
import { appUrl } from "@/lib/util";
import { AccessToken, EgressClient, RoomServiceClient, StreamOutput, StreamProtocol } from "livekit-server-sdk";
import { SignJWT, jwtVerify } from "jose";

export function livekitConfigured() {
  return Boolean(process.env.LIVEKIT_API_KEY && process.env.LIVEKIT_API_SECRET && process.env.NEXT_PUBLIC_LIVEKIT_URL);
}

/** LiveKit room name for one of our rooms. Unique across all workspaces. */
export function livekitRoomName(roomId: string) {
  return `es-${roomId}`;
}

export type StageRole = "host" | "speaker" | "attendee";

/**
 * Who can publish audio/video:
 * - hosts and speakers always can
 * - attendees can in breakout rooms only; on webinar/panel/keynote stages they watch and chat
 */
export async function createLivekitToken(opts: {
  roomId: string;
  identity: string;
  name: string;
  role: StageRole;
  sessionType: "webinar" | "panel" | "keynote" | "breakout";
}) {
  const canPublish = opts.role !== "attendee" || opts.sessionType === "breakout";
  const at = new AccessToken(process.env.LIVEKIT_API_KEY, process.env.LIVEKIT_API_SECRET, {
    identity: opts.identity,
    name: opts.name,
    ttl: "6h",
    metadata: JSON.stringify({ role: opts.role }),
  });
  at.addGrant({
    room: livekitRoomName(opts.roomId),
    roomJoin: true,
    canSubscribe: true,
    canPublish,
    canPublishData: true, // chat
    roomAdmin: opts.role === "host",
  });
  return at.toJwt();
}

/* Speaker invite links: signed so organizers can share them without creating accounts. */

function key() {
  return new TextEncoder().encode(process.env.SESSION_SECRET ?? "dev-only-secret-change-me-dev-only-secret");
}

export async function createSpeakerKey(sessionId: string) {
  return new SignJWT({ sid: sessionId, role: "speaker" })
    .setProtectedHeader({ alg: "HS256" })
    .setExpirationTime("30d")
    .sign(key());
}

export async function verifySpeakerKey(k: string, sessionId: string) {
  try {
    const { payload } = await jwtVerify(k, key());
    return payload.sid === sessionId && payload.role === "speaker";
  } catch {
    return false;
  }
}

/* ---------- Broadcast: send the stage to Mux ---------- */

/** HTTPS address of the LiveKit server API (derived from the wss:// URL unless LIVEKIT_API_URL is set). */
function livekitApiUrl() {
  if (process.env.LIVEKIT_API_URL) return process.env.LIVEKIT_API_URL;
  return (process.env.NEXT_PUBLIC_LIVEKIT_URL ?? "").replace(/^wss:/, "https:").replace(/^ws:/, "http:");
}

function egressClient() {
  return new EgressClient(livekitApiUrl(), process.env.LIVEKIT_API_KEY, process.env.LIVEKIT_API_SECRET);
}

/**
 * Starts sending a room's speakers to an RTMP destination such as Mux. LiveKit's recorder
 * opens our own broadcast page (/broadcast-view/<session>), which follows the host's layout
 * live. Set BROADCAST_TEMPLATE=livekit to fall back to LiveKit's built-in layouts.
 * Returns the egress id, needed to stop it.
 */
export async function startStageBroadcast(roomId: string, rtmpUrl: string, sessionId: string, layout: StageLayout) {
  const builtIn = process.env.BROADCAST_TEMPLATE === "livekit";
  const info = await egressClient().startRoomCompositeEgress(
    livekitRoomName(roomId),
    new StreamOutput({ protocol: StreamProtocol.RTMP, urls: [rtmpUrl] }),
    builtIn
      ? { layout: layout === "grid" ? "grid" : layout === "spotlight" ? "single-speaker" : "speaker" }
      : { layout, customBaseUrl: `${appUrl()}/broadcast-view/${sessionId}` },
  );
  return info.egressId;
}

/** Tells everyone in the room (and the broadcast page) the host's layout, instantly. */
export async function setRoomLayout(roomId: string, state: LayoutState) {
  try {
    await new RoomServiceClient(livekitApiUrl(), process.env.LIVEKIT_API_KEY, process.env.LIVEKIT_API_SECRET).updateRoomMetadata(
      livekitRoomName(roomId),
      JSON.stringify(state),
    );
  } catch (err) {
    // The room may not exist yet (nobody has joined); the page reads the saved layout then.
    console.warn("[livekit] updateRoomMetadata", err);
  }
}

export async function stopStageBroadcast(egressId: string) {
  try {
    await egressClient().stopEgress(egressId);
  } catch (err) {
    // Already stopped (e.g. the room emptied): treat as success.
    console.warn("[broadcast] stopEgress", err);
  }
}

/** Removes someone from a room (e.g. a guest the host takes off stage). Ignores "not found". */
export async function removeFromRoom(roomId: string, identity: string) {
  try {
    await new RoomServiceClient(livekitApiUrl(), process.env.LIVEKIT_API_KEY, process.env.LIVEKIT_API_SECRET).removeParticipant(
      livekitRoomName(roomId),
      identity,
    );
  } catch (err) {
    console.warn("[livekit] removeParticipant", err);
  }
}
