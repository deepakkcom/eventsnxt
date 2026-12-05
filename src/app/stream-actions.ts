"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { and, count, eq } from "drizzle-orm";
import { z } from "zod";
import { db, events, sessions, streamTargets, users, workspaces } from "@/db";
import { assertMember, getUserId } from "@/lib/auth";
import { addSimulcastTarget, MAX_SIMULCAST_TARGETS, muxErrorText, removeSimulcastTarget } from "@/lib/mux";
import { STREAM_PLATFORMS } from "@/lib/stream-platforms";
import { isAdminEmail } from "@/lib/admin";

/** Mux keeps a stream open for its 60-second reconnect window after a broadcast stops. */
const WIND_DOWN_MS = 75_000;
const FINISHING = "The broadcast is still finishing up. You can change platforms about a minute after it stops.";
function windingDown(stoppedAt: Date | null) {
  return Boolean(stoppedAt && Date.now() - stoppedAt.getTime() < WIND_DOWN_MS);
}

function back(eventId: string, error?: string): never {
  redirect(`/dashboard/events/${eventId}${error ? `?error=${encodeURIComponent(error)}` : ""}`);
}

async function loadSession(eventId: string, sessionId: string) {
  const userId = await getUserId();
  if (!userId) redirect("/login");
  const [row] = await db
    .select({ session: sessions, event: events })
    .from(sessions)
    .innerJoin(events, eq(events.id, sessions.eventId))
    .where(and(eq(sessions.id, sessionId), eq(sessions.eventId, eventId)))
    .limit(1);
  if (!row) throw new Error("Session not found");
  await assertMember(userId, row.event.workspaceId, "manage_events");
  return row;
}

const targetSchema = z.object({
  platform: z.enum(["youtube", "linkedin", "facebook", "custom"]),
  url: z.string().trim().max(500).optional().default(""),
  streamKey: z.string().trim().min(4).max(500),
  label: z.string().trim().max(60).optional().default(""),
});

/** Adds a platform (YouTube, LinkedIn…) that receives a copy of this session's broadcast. */
export async function addStreamTarget(eventId: string, sessionId: string, formData: FormData) {
  const { session, event } = await loadSession(eventId, sessionId);
  const parsed = targetSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) back(eventId, "Paste the stream key from the platform.");
  const d = parsed.data;
  const url = d.url || STREAM_PLATFORMS[d.platform].defaultUrl;
  // Common mix-up: the platform's server URL pasted into the key box.
  const k = d.streamKey.toLowerCase();
  if (k.includes("://") || k.startsWith("rtmp") || k.includes(".com/") || /^live2?$/.test(k) || url.toLowerCase().endsWith(k)) {
    back(eventId, `That looks like the ${STREAM_PLATFORMS[d.platform].label} stream URL, not the stream key. Copy the box labelled "Stream key" instead.`);
  }
  if (!/^rtmps?:\/\/[^\s]+$/i.test(url)) back(eventId, "The server URL should start with rtmp:// or rtmps://");
  if (!session.muxLiveStreamId) back(eventId, "Turn on broadcast mode for this session first.");
  if (session.egressId) back(eventId, "Stop the broadcast before changing where it streams to.");
  if (windingDown(session.broadcastStoppedAt)) back(eventId, FINISHING);

  const [ws] = await db.select({ max: workspaces.maxStreamTargets }).from(workspaces).where(eq(workspaces.id, event.workspaceId)).limit(1);
  const [{ n }] = await db.select({ n: count() }).from(streamTargets).where(eq(streamTargets.sessionId, sessionId));
  const allowed = (await viewerIsAdmin()) ? MAX_SIMULCAST_TARGETS : Math.min(ws?.max ?? 0, MAX_SIMULCAST_TARGETS);
  if (allowed === 0) back(eventId, "Streaming to other platforms isn't included in your plan. Upgrade or ask us for a quote.");
  if (n >= allowed) back(eventId, `Your plan allows ${allowed} ${allowed === 1 ? "platform" : "platforms"} per session. Remove one first, or ask us for more.`);

  let muxTargetId = "";
  let failure = "";
  try {
    muxTargetId = await addSimulcastTarget(session.muxLiveStreamId, url, d.streamKey, `${sessionId}:${d.platform}`);
  } catch (err) {
    console.error("[simulcast] add failed", err);
    failure = muxErrorText(err, await viewerIsAdmin());
  }
  if (failure) back(eventId, `Couldn't add the platform (if you're streaming from OBS, stop it first). ${failure}`);
  await db.insert(streamTargets).values({ sessionId, platform: d.platform, label: d.label, url, streamKey: d.streamKey, muxTargetId });
  revalidatePath(`/dashboard/events/${eventId}`);
  back(eventId);
}

export async function removeStreamTarget(eventId: string, sessionId: string, targetId: string) {
  const { session } = await loadSession(eventId, sessionId);
  if (session.egressId) back(eventId, "Stop the broadcast before changing where it streams to.");
  if (windingDown(session.broadcastStoppedAt)) back(eventId, FINISHING);
  const [t] = await db
    .select()
    .from(streamTargets)
    .where(and(eq(streamTargets.id, targetId), eq(streamTargets.sessionId, sessionId)))
    .limit(1);
  if (!t) back(eventId);
  if (t.muxTargetId && session.muxLiveStreamId) {
    try {
      await removeSimulcastTarget(session.muxLiveStreamId, t.muxTargetId);
    } catch (err) {
      console.error("[simulcast] remove failed", err);
      back(eventId, "Couldn't remove the platform yet: the stream may still be closing. Try again in a minute (if you stream from OBS, stop it first).");
    }
  }
  await db.delete(streamTargets).where(eq(streamTargets.id, targetId));
  revalidatePath(`/dashboard/events/${eventId}`);
  back(eventId);
}

/** Platform admins see Mux's exact error; customers see a plain message. */
async function viewerIsAdmin() {
  const userId = await getUserId();
  if (!userId) return false;
  const [u] = await db.select({ email: users.email }).from(users).where(eq(users.id, userId)).limit(1);
  return Boolean(u && isAdminEmail(u.email));
}
