import "server-only";
import { AccessToken } from "livekit-server-sdk";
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
