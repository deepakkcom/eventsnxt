/**
 * Who appears on a webinar, panel or keynote stage.
 * Hosts and speakers are shown; attendees watch and chat but get no video tile.
 * The role comes from the participant metadata set in the LiveKit token (see lib/livekit.ts).
 */
export function roleFromMetadata(metadata: string | undefined | null): "host" | "speaker" | "attendee" | null {
  if (!metadata) return null;
  try {
    const role = (JSON.parse(metadata) as { role?: unknown }).role;
    return role === "host" || role === "speaker" || role === "attendee" ? role : null;
  } catch {
    return null;
  }
}

export function isPresenter(p: { metadata?: string; permissions?: { canPublish?: boolean } }) {
  const role = roleFromMetadata(p.metadata);
  if (role) return role !== "attendee";
  // Unknown role (e.g. a recorder or a token made elsewhere): show it only if it can publish.
  return Boolean(p.permissions?.canPublish);
}
