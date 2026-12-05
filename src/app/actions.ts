"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import bcrypt from "bcryptjs";
import { and, count, eq, gt, isNotNull, isNull, lt } from "drizzle-orm";
import { z } from "zod";
import { db, events, memberships, quoteRequests, registrations, rooms, sessionQuestions, sessions, streamTargets, users, workspaces } from "@/db";
import { assertMember, createSession, destroySession, getUserId, requireUser, setActiveWorkspace } from "@/lib/auth";
import { can, type Capability } from "@/lib/permissions";
import { sendEmail } from "@/lib/email";
import { appUrl, fmtDateTime, parseLocal, shortId, slugify, TIMEZONES, token } from "@/lib/util";
import { isStageLayout } from "@/lib/stage-layout";
import { activeAssetId, createMuxLiveStream, deleteRecording, latestRecording, muxErrorText, muxIngestUrl } from "@/lib/mux";
import { setRoomLayout, startStageBroadcast, stopStageBroadcast } from "@/lib/livekit";
import { isAdminEmail, requireAdmin } from "@/lib/admin";
import { PLANS } from "@/lib/plans";

/* ---------------- Auth ---------------- */

const signupSchema = z.object({
  name: z.string().trim().min(2),
  email: z.email().transform((e) => e.toLowerCase()),
  password: z.string().min(8),
  company: z.string().trim().min(2),
});

export async function signup(formData: FormData) {
  const parsed = signupSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) redirect("/signup?error=Please+fill+every+field+(password+8%2B+characters)");
  const { name, email, password, company } = parsed.data;

  const existing = await db.select({ id: users.id }).from(users).where(eq(users.email, email)).limit(1);
  if (existing[0]) redirect("/signup?error=That+email+is+already+registered");

  const userId = await db.transaction(async (tx) => {
    const [u] = await tx
      .insert(users)
      .values({ name, email, passwordHash: await bcrypt.hash(password, 10) })
      .returning({ id: users.id });
    const [w] = await tx
      .insert(workspaces)
      .values({
        name: company,
        slug: `${slugify(company)}-${shortId()}`,
        contactEmail: email,
        plan: "free",
        maxEvents: PLANS.free.maxEvents,
        maxAttendeesPerEvent: PLANS.free.maxAttendeesPerEvent,
        replayMonths: PLANS.free.replayMonths,
        maxSeats: PLANS.free.teamSeats,
        maxStreamTargets: PLANS.free.streamTargets,
      })
      .returning({ id: workspaces.id });
    await tx.insert(memberships).values({ userId: u.id, workspaceId: w.id, role: "owner" });
    return u.id;
  });

  await createSession(userId);
  redirect("/dashboard");
}

export async function login(formData: FormData) {
  const email = String(formData.get("email") ?? "").toLowerCase().trim();
  const password = String(formData.get("password") ?? "");
  const [u] = await db.select().from(users).where(eq(users.email, email)).limit(1);
  const next = String(formData.get("next") ?? "");
  const safeNext = next.startsWith("/") && !next.startsWith("//") ? next : "/dashboard";
  if (!u || !(await bcrypt.compare(password, u.passwordHash))) {
    redirect(`/login?error=Wrong+email+or+password${safeNext !== "/dashboard" ? `&next=${encodeURIComponent(safeNext)}` : ""}`);
  }
  await createSession(u.id);
  redirect(safeNext);
}

export async function logout() {
  await destroySession();
  redirect("/");
}

/* ---------------- Events ---------------- */

const eventSchema = z.object({
  title: z.string().trim().min(3),
  description: z.string().trim().default(""),
  startsAt: z.string(),
  endsAt: z.string(),
  timezone: z.string().refine((t) => TIMEZONES.includes(t)).default("Asia/Kolkata"),
  capacity: z.coerce.number().int().positive().optional().or(z.literal("").transform(() => undefined)),
  requiresApproval: z.string().optional(),
});

export async function createEvent(formData: FormData) {
  const { workspace, user, role } = await requireUser();
  if (!can(role, "manage_events")) redirect("/dashboard?error=Your+role+can't+create+events");
  const parsed = eventSchema.safeParse(Object.fromEntries(formData));
  const startsAt = parsed.success ? parseLocal(parsed.data.startsAt, parsed.data.timezone) : null;
  const endsAt = parsed.success ? parseLocal(parsed.data.endsAt, parsed.data.timezone) : null;
  if (!parsed.success || !startsAt || !endsAt || endsAt <= startsAt) {
    redirect("/dashboard?error=Check+the+title+and+that+the+end+time+is+after+the+start");
  }

  const [{ n }] = await db.select({ n: count() }).from(events).where(eq(events.workspaceId, workspace.id));
  if (n >= workspace.maxEvents && !isAdminEmail(user.email)) redirect("/dashboard?error=Your+plan's+event+limit+is+reached.+Upgrade+in+Billing.");

  const d = parsed.data;
  const [e] = await db
    .insert(events)
    .values({
      workspaceId: workspace.id,
      title: d.title,
      slug: `${slugify(d.title)}-${shortId()}`,
      description: d.description,
      startsAt,
      endsAt,
      timezone: d.timezone,
      capacity: d.capacity ?? null,
      requiresApproval: d.requiresApproval === "on",
    })
    .returning({ id: events.id });
  redirect(`/dashboard/events/${e.id}`);
}

async function loadOwnedEvent(eventId: string, cap: Capability = "manage_events") {
  const userId = await getUserId();
  if (!userId) redirect("/login");
  const [e] = await db.select().from(events).where(eq(events.id, eventId)).limit(1);
  if (!e) throw new Error("Event not found");
  await assertMember(userId, e.workspaceId, cap);
  return e;
}

export async function setEventStatus(eventId: string, status: "draft" | "published" | "live" | "ended") {
  await loadOwnedEvent(eventId);
  await db.update(events).set({ status }).where(eq(events.id, eventId));
  revalidatePath(`/dashboard/events/${eventId}`);
}

const sessionSchema = z.object({
  title: z.string().trim().min(2),
  type: z.enum(["webinar", "panel", "keynote", "breakout"]),
  track: z.string().trim().default("Main stage"),
  startsAt: z.string(),
  endsAt: z.string(),
  speakers: z.string().trim().default(""),
  breakoutRooms: z.coerce.number().int().min(1).max(50).default(4),
});

export async function addSession(eventId: string, formData: FormData) {
  const e = await loadOwnedEvent(eventId);
  const parsed = sessionSchema.safeParse(Object.fromEntries(formData));
  const startsAt = parsed.success ? parseLocal(parsed.data.startsAt, e.timezone) : null;
  const endsAt = parsed.success ? parseLocal(parsed.data.endsAt, e.timezone) : null;
  if (!parsed.success || !startsAt || !endsAt || endsAt <= startsAt) {
    redirect(`/dashboard/events/${eventId}?error=Check+the+session+fields+and+times`);
  }
  const d = parsed.data;

  const [s] = await db
    .insert(sessions)
    .values({ eventId, title: d.title, type: d.type, track: d.track || "Main stage", startsAt, endsAt, speakers: d.speakers })
    .returning();

  if (d.type === "breakout") {
    await db.insert(rooms).values(
      Array.from({ length: d.breakoutRooms }, (_, i) => ({ sessionId: s.id, name: `Room ${i + 1}`, capacity: 25 })),
    );
  } else {
    await db.insert(rooms).values({ sessionId: s.id, name: "Stage", capacity: 10000 });
  }
  revalidatePath(`/dashboard/events/${eventId}`);
}

export async function deleteSession(eventId: string, sessionId: string) {
  await loadOwnedEvent(eventId);
  await db.delete(sessions).where(and(eq(sessions.id, sessionId), eq(sessions.eventId, eventId)));
  revalidatePath(`/dashboard/events/${eventId}`);
}

export async function addBreakoutRoom(eventId: string, sessionId: string, formData: FormData) {
  await loadOwnedEvent(eventId);
  const name = String(formData.get("name") ?? "").trim() || `Room ${shortId(2)}`;
  await db.insert(rooms).values({ sessionId, name });
  revalidatePath(`/dashboard/events/${eventId}`);
}

/* ---------------- Broadcast mode ---------------- */

/** Turns on broadcast mode: attendees watch through Mux (any audience size); speakers stay on the LiveKit stage. */
export async function enableBroadcast(eventId: string, sessionId: string) {
  await loadOwnedEvent(eventId);
  const [s] = await db.select().from(sessions).where(and(eq(sessions.id, sessionId), eq(sessions.eventId, eventId))).limit(1);
  if (!s || s.type === "breakout") redirect(`/dashboard/events/${eventId}?error=Broadcast+mode+is+for+webinars,+panels+and+keynotes`);
  if (s.muxLiveStreamId) return;
  let stream: Awaited<ReturnType<typeof createMuxLiveStream>>;
  let failure = "";
  try {
    stream = await createMuxLiveStream();
  } catch (err) {
    console.error("[broadcast] Mux create live stream failed", err);
    stream = null;
    failure = muxErrorText(err, await viewerIsAdmin());
  }
  if (failure) redirect(`/dashboard/events/${eventId}?error=${encodeURIComponent(`Couldn't turn on broadcast mode. ${failure}`)}`);
  if (!stream) redirect(`/dashboard/events/${eventId}?error=Add+MUX_TOKEN_ID+and+MUX_TOKEN_SECRET+in+Render+to+use+broadcast+mode`);
  await db
    .update(sessions)
    .set({ muxLiveStreamId: stream.id, muxStreamKey: stream.streamKey, muxPlaybackId: stream.playbackId })
    .where(eq(sessions.id, sessionId));
  revalidatePath(`/dashboard/events/${eventId}`);
}

/** Turns broadcast mode off again (only while not broadcasting). Recordings already made are kept. */
export async function disableBroadcast(eventId: string, sessionId: string) {
  await loadOwnedEvent(eventId);
  const off = await db
    .update(sessions)
    .set({ muxLiveStreamId: null, muxStreamKey: null, muxPlaybackId: null })
    .where(and(eq(sessions.id, sessionId), eq(sessions.eventId, eventId), isNull(sessions.egressId)))
    .returning({ id: sessions.id });
  // Platforms were attached to the old Mux stream; they'd need setting up again.
  if (off.length) await db.delete(streamTargets).where(eq(streamTargets.sessionId, sessionId));
  revalidatePath(`/dashboard/events/${eventId}`);
}

async function loadOwnedSession(sessionId: string, cap: Capability = "run_stage") {
  const userId = await getUserId();
  if (!userId) throw new Error("Not signed in");
  const [row] = await db
    .select({ session: sessions, event: events })
    .from(sessions)
    .innerJoin(events, eq(events.id, sessions.eventId))
    .where(eq(sessions.id, sessionId))
    .limit(1);
  if (!row) throw new Error("Session not found");
  await assertMember(userId, row.event.workspaceId, cap);
  return row;
}

export type BroadcastResult = { ok: true } | { ok: false; error: string };

/**
 * Host action: start sending the stage to Mux (and any other platforms).
 * A test broadcast works before the event is live; attendees don't see it, but the
 * host's preview and the platforms (YouTube, LinkedIn…) receive it.
 */
export async function startBroadcast(sessionId: string, test = false): Promise<BroadcastResult> {
  const { session, event } = await loadOwnedSession(sessionId);
  if (!session.muxStreamKey) return { ok: false, error: "Turn on broadcast mode for this session first." };
  if (session.egressId) return { ok: true };
  if (!test && event.status !== "live") return { ok: false, error: "Click Go live on the event first, or run a test broadcast." };
  const [stage] = await db.select().from(rooms).where(eq(rooms.sessionId, sessionId)).limit(1);
  if (!stage) return { ok: false, error: "This session has no stage." };
  try {
    const layout = isStageLayout(session.stageLayout) ? session.stageLayout : "speaker";
    await setRoomLayout(stage.id, { layout, spotlight: session.spotlightIdentity });
    const egressId = await startStageBroadcast(stage.id, muxIngestUrl(session.muxStreamKey), sessionId, layout);
    await db
      .update(sessions)
      .set({ egressId, broadcastStartedAt: new Date(), broadcastTest: test, testAssetIds: test ? session.testAssetIds : await keepRealRecording(session) })
      .where(eq(sessions.id, sessionId));
    return { ok: true };
  } catch (err) {
    console.error("[broadcast] start failed", err);
    return { ok: false, error: "Couldn't start the broadcast. Make sure a speaker is on stage, then try again." };
  }
}

/**
 * If a real broadcast starts within Mux's reconnect window after a test, Mux keeps writing
 * the same recording, so it's no longer a test recording.
 */
async function keepRealRecording(session: typeof sessions.$inferSelect) {
  if (!session.testAssetIds.length || !session.muxLiveStreamId) return session.testAssetIds;
  const active = await activeAssetId(session.muxLiveStreamId);
  return session.testAssetIds.filter((id) => id !== active);
}

/** Host action: turn a running test broadcast into the real one, without interrupting it. */
export async function goLiveFromTest(sessionId: string): Promise<BroadcastResult> {
  const { session, event } = await loadOwnedSession(sessionId);
  if (!session.egressId) return { ok: false, error: "The test broadcast has stopped. Start the broadcast again." };
  if (event.status !== "live") return { ok: false, error: "Click Go live on the event first." };
  await db
    .update(sessions)
    .set({ broadcastTest: false, broadcastStartedAt: new Date(), testAssetIds: await keepRealRecording(session) })
    .where(eq(sessions.id, sessionId));
  return { ok: true };
}

/** Host action: stop the broadcast. Mux finishes the recording a few minutes later. */
export async function stopBroadcast(sessionId: string): Promise<BroadcastResult> {
  const { session } = await loadOwnedSession(sessionId);
  if (session.egressId) await stopStageBroadcast(session.egressId);
  // Remember a test's recording so it's never published as the replay (deleted when one is).
  let testAssetIds = session.testAssetIds;
  if (session.broadcastTest && session.muxLiveStreamId) {
    const id = await activeAssetId(session.muxLiveStreamId);
    if (id && !testAssetIds.includes(id)) testAssetIds = [...testAssetIds, id];
  }
  await db
    .update(sessions)
    .set({ egressId: null, broadcastStartedAt: null, broadcastTest: false, testAssetIds, broadcastStoppedAt: new Date() })
    .where(eq(sessions.id, sessionId));
  return { ok: true };
}

/* ---------------- Replays ---------------- */

/** Publishes the latest broadcast recording as a replay for registered attendees. */
export async function publishReplay(eventId: string, sessionId: string) {
  const e = await loadOwnedEvent(eventId);
  const [s] = await db.select().from(sessions).where(and(eq(sessions.id, sessionId), eq(sessions.eventId, eventId))).limit(1);
  if (!s?.muxLiveStreamId) redirect(`/dashboard/events/${eventId}?error=Only+broadcast+sessions+are+recorded`);
  const [plan] = await db.select({ months: workspaces.replayMonths }).from(workspaces).where(eq(workspaces.id, e.workspaceId)).limit(1);
  if (!plan || plan.months < 1) redirect(`/dashboard/events/${eventId}?error=Replays+aren't+included+in+your+plan.+Upgrade+or+ask+us+for+a+quote.`);
  let rec: Awaited<ReturnType<typeof latestRecording>> = null;
  let failure = "";
  try {
    rec = await latestRecording(s.muxLiveStreamId, s.testAssetIds);
  } catch (err) {
    console.error("[replay] Mux lookup failed", err);
    failure = muxErrorText(err, await viewerIsAdmin());
  }
  if (failure) redirect(`/dashboard/events/${eventId}?error=${encodeURIComponent(`Couldn't fetch the recording. ${failure}`)}`);
  if (!rec) redirect(`/dashboard/events/${eventId}?error=No+finished+recording+yet.+Mux+needs+a+few+minutes+after+the+broadcast+stops.`);
  const [ws] = await db.select({ months: workspaces.replayMonths }).from(workspaces).where(eq(workspaces.id, e.workspaceId)).limit(1);
  const until = new Date();
  until.setMonth(until.getMonth() + Math.max(1, ws?.months ?? 1));
  await db
    .update(sessions)
    .set({ replayAssetId: rec.assetId, replayPlaybackId: rec.playbackId, replayUntil: until, testAssetIds: [] })
    .where(eq(sessions.id, sessionId));
  // Test recordings are no longer needed; deleting them stops storage charges.
  for (const id of s.testAssetIds) await deleteRecording(id);
  revalidatePath(`/dashboard/events/${eventId}`);
}

/** Removes a replay and deletes the recording from Mux (stops storage charges). */
export async function removeReplay(eventId: string, sessionId: string) {
  await loadOwnedEvent(eventId);
  const [s] = await db.select().from(sessions).where(and(eq(sessions.id, sessionId), eq(sessions.eventId, eventId))).limit(1);
  if (s?.replayAssetId) await deleteRecording(s.replayAssetId);
  await db
    .update(sessions)
    .set({ replayAssetId: null, replayPlaybackId: null, replayUntil: null })
    .where(eq(sessions.id, sessionId));
  revalidatePath(`/dashboard/events/${eventId}`);
}

/** Admin: delete recordings whose replay period has ended. */
export async function adminDeleteExpiredRecordings() {
  await requireAdmin();
  const expired = await db
    .select({ id: sessions.id, assetId: sessions.replayAssetId })
    .from(sessions)
    .where(and(isNotNull(sessions.replayAssetId), lt(sessions.replayUntil, new Date())));
  for (const r of expired) {
    if (r.assetId) await deleteRecording(r.assetId);
    await db.update(sessions).set({ replayAssetId: null, replayPlaybackId: null, replayUntil: null }).where(eq(sessions.id, r.id));
  }
  revalidatePath("/admin");
  redirect(`/admin?cleaned=${expired.length}`);
}

export async function setRegistrationStatus(eventId: string, registrationId: string, status: "approved" | "rejected") {
  const e = await loadOwnedEvent(eventId);
  const [r] = await db
    .update(registrations)
    .set({ status })
    .where(and(eq(registrations.id, registrationId), eq(registrations.eventId, eventId)))
    .returning();
  if (r && status === "approved") {
    const [org] = await db
      .select({ name: workspaces.name, contactEmail: workspaces.contactEmail })
      .from(workspaces)
      .where(eq(workspaces.id, e.workspaceId))
      .limit(1);
    await sendEmail(
      r.email,
      `You're in: ${e.title}`,
      joinEmailHtml(org, e.title, e.slug, r.accessToken, e.startsAt, e.timezone),
      organizerEmailOpts(org),
    );
  }
  revalidatePath(`/dashboard/events/${eventId}`);
}

/* ---------------- Public registration ---------------- */

const regSchema = z.object({
  name: z.string().trim().min(2),
  email: z.email().transform((e) => e.toLowerCase()),
  organization: z.string().trim().default(""),
  jobTitle: z.string().trim().default(""),
  utmSource: z.string().optional(),
  utmMedium: z.string().optional(),
  utmCampaign: z.string().optional(),
  ref: z.string().optional(),
});

function esc(s: string) {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}

type Organizer = { name: string; contactEmail: string | null };

/** Sender name and Reply-To for emails sent on behalf of an organizer. */
function organizerEmailOpts(org: Organizer) {
  return { fromName: org.name, replyTo: org.contactEmail };
}

function contactLine(org: Organizer) {
  return org.contactEmail
    ? `<p style="color:#64748b;font-size:13px">Questions? Reply to this email to reach ${esc(org.name)}.</p>`
    : "";
}

function joinEmailHtml(org: Organizer, title: string, slug: string, accessToken: string, startsAt: Date, tz: string) {
  const link = `${appUrl()}/e/${slug}/join?t=${accessToken}`;
  return `<p>You're registered for <strong>${esc(title)}</strong> by ${esc(org.name)}, starting ${fmtDateTime(startsAt, tz)} (${tz}).</p>
<p>Your personal join link (don't share it):<br><a href="${link}">${link}</a></p>
${contactLine(org)}`;
}

function pendingEmailHtml(org: Organizer, title: string) {
  return `<p>Thanks! ${esc(org.name)} will review your registration for <strong>${esc(title)}</strong> and email you a join link.</p>
${contactLine(org)}`;
}

export async function register(slug: string, formData: FormData) {
  const [e] = await db
    .select({ event: events, workspace: workspaces })
    .from(events)
    .innerJoin(workspaces, eq(workspaces.id, events.workspaceId))
    .where(eq(events.slug, slug))
    .limit(1);
  if (!e || e.event.status === "draft" || e.event.status === "ended") redirect(`/e/${slug}?error=Registration+is+closed`);

  const parsed = regSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) redirect(`/e/${slug}?error=Please+enter+your+name+and+a+valid+email`);
  const d = parsed.data;

  const [{ n }] = await db
    .select({ n: count() })
    .from(registrations)
    .where(eq(registrations.eventId, e.event.id));
  const limit = Math.min(e.event.capacity ?? Infinity, e.workspace.maxAttendeesPerEvent);
  if (n >= limit) redirect(`/e/${slug}?error=Sorry,+this+event+is+full`);

  const accessToken = token();
  const status = e.event.requiresApproval ? "pending" : "approved";
  const inserted = await db
    .insert(registrations)
    .values({
      eventId: e.event.id,
      name: d.name,
      email: d.email,
      organization: d.organization,
      jobTitle: d.jobTitle,
      status,
      accessToken,
      utmSource: d.utmSource || null,
      utmMedium: d.utmMedium || null,
      utmCampaign: d.utmCampaign || null,
      referredBy: d.ref || null,
    })
    .onConflictDoNothing()
    .returning({ id: registrations.id });

  if (!inserted[0]) redirect(`/e/${slug}/registered?already=1`);

  if (status === "approved") {
    await sendEmail(
      d.email,
      `You're in: ${e.event.title}`,
      joinEmailHtml(e.workspace, e.event.title, slug, accessToken, e.event.startsAt, e.event.timezone),
      organizerEmailOpts(e.workspace),
    );
    redirect(`/e/${slug}/registered?t=${accessToken}`);
  }
  await sendEmail(
    d.email,
    `Registration received: ${e.event.title}`,
    pendingEmailHtml(e.workspace, e.event.title),
    organizerEmailOpts(e.workspace),
  );
  redirect(`/e/${slug}/registered?pending=1`);
}

/* ---------------- Email check ---------------- */

/** Sends a test email to the signed-in organizer so they can confirm the mail settings work. */
export async function sendTestEmail() {
  const { user, workspace } = await requireUser();
  try {
    await sendEmail(
      user.email,
      "EventsNxt test email",
      `<p>Hi ${esc(user.name)},</p><p>Your EventsNxt email settings are working.</p>
<p>Attendee emails will show as <strong>"${esc(workspace.name)} via EventsNxt"</strong>, and replies will go to
<strong>${esc(workspace.contactEmail ?? "(no contact email set)")}</strong>. Try replying to this email to check.</p>`,
      { ...organizerEmailOpts(workspace), throwOnError: true },
    );
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    redirect(`/dashboard?emailError=${encodeURIComponent(msg.slice(0, 200))}`);
  }
  redirect(`/dashboard?emailSent=${encodeURIComponent(user.email)}`);
}

/* ---------------- Workspace settings ---------------- */

const settingsSchema = z.object({
  name: z.string().trim().min(2).max(80),
  contactEmail: z.email().transform((e) => e.toLowerCase()),
  brandColor: z.string().regex(/^#[0-9a-fA-F]{6}$/),
});

export async function updateWorkspaceSettings(formData: FormData) {
  const { workspace, role } = await requireUser();
  if (role !== "owner") redirect("/dashboard/settings?error=Only+the+workspace+owner+can+change+settings");
  const parsed = settingsSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) redirect("/dashboard/settings?error=Check+the+name,+email+and+color");
  await db.update(workspaces).set(parsed.data).where(eq(workspaces.id, workspace.id));
  revalidatePath("/dashboard", "layout");
  redirect("/dashboard/settings?saved=1");
}

/* ---------------- Platform admin ---------------- */

const adminPlanSchema = z.object({
  workspaceId: z.uuid(),
  plan: z.enum(["free", "starter", "growth", "pro", "enterprise", "one_time"]),
  maxEvents: z.coerce.number().int().min(0).max(100000),
  maxAttendeesPerEvent: z.coerce.number().int().min(0).max(1000000),
  months: z.coerce.number().int().min(0).max(36),
  replayMonths: z.coerce.number().int().min(0).max(36).default(0),
  maxSeats: z.coerce.number().int().min(1).max(10000).default(1),
  maxStreamTargets: z.coerce.number().int().min(0).max(6).default(0),
});

/** Admin-only: set a workspace's plan and limits by hand (e.g. invoiced enterprise customers). */
export async function adminSetPlan(formData: FormData) {
  await requireAdmin();
  const parsed = adminPlanSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) redirect("/admin?error=Check+the+values");
  const d = parsed.data;
  await db
    .update(workspaces)
    .set({
      plan: d.plan,
      maxEvents: d.maxEvents,
      maxAttendeesPerEvent: d.maxAttendeesPerEvent,
      replayMonths: d.replayMonths,
      maxSeats: d.maxSeats,
      maxStreamTargets: d.maxStreamTargets,
      planRenewsAt: d.months > 0 ? new Date(Date.now() + d.months * 31 * 86400_000) : null,
    })
    .where(eq(workspaces.id, d.workspaceId));
  revalidatePath("/admin");
  redirect("/admin?saved=1");
}

/* ---------------- Admin: quotes ---------------- */

const adminQuoteSchema = z.object({
  name: z.string().trim().min(1).max(80),
  email: z.email().transform((e) => e.toLowerCase()),
  company: z.string().trim().min(1).max(120),
  phone: z.string().trim().max(30).default(""),
  billing: z.enum(["monthly", "annual", "one_time"]),
  events: z.coerce.number().int().min(1).max(10000),
  attendees: z.coerce.number().int().min(1).max(10_000_000),
  hours: z.coerce.number().min(0.5).max(720),
  price: z.coerce.number().int().min(0),
  recordingMonths: z.coerce.number().int().min(0).max(36).default(0),
  replayPercent: z.coerce.number().int().min(0).max(100).default(20),
  streamPlatforms: z.coerce.number().int().min(0).max(6).default(0),
  notes: z.string().trim().max(2000).default(""),
});

/** Admin-only: record a quote prepared by hand (e.g. from an email or WhatsApp enquiry). */
export async function adminSaveQuote(formData: FormData) {
  await requireAdmin();
  const parsed = adminQuoteSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) redirect("/admin/quotes?error=Fill+in+name,+email,+organization+and+price");
  const d = parsed.data;
  await db.insert(quoteRequests).values({
    name: d.name,
    email: d.email,
    company: d.company,
    phone: d.phone,
    billing: d.billing,
    eventsPerMonth: d.events,
    attendeesPerEvent: d.attendees,
    hoursPerEvent: Math.round(d.hours * 10),
    recordingMonths: d.recordingMonths,
    replayPercent: d.replayPercent,
    streamPlatforms: d.streamPlatforms,
    notes: d.notes,
    quotedInr: d.price,
    source: "admin",
  });
  revalidatePath("/admin/quotes");
  redirect("/admin/quotes?saved=1");
}

/** Admin-only: track a quote through the sales pipeline. */
export async function adminSetQuoteStatus(quoteId: string, status: "new" | "contacted" | "won" | "lost") {
  await requireAdmin();
  await db.update(quoteRequests).set({ status }).where(eq(quoteRequests.id, quoteId));
  revalidatePath("/admin/quotes");
}

/* ---------------- Workspace switcher ---------------- */

export async function switchWorkspace(workspaceId: string) {
  const userId = await getUserId();
  if (!userId) redirect("/login");
  await assertMember(userId, workspaceId);
  await setActiveWorkspace(workspaceId);
  redirect("/dashboard");
}

/** Platform admins see Mux's exact error; customers see a plain message. */
async function viewerIsAdmin() {
  const userId = await getUserId();
  if (!userId) return false;
  const [u] = await db.select({ email: users.email }).from(users).where(eq(users.id, userId)).limit(1);
  return Boolean(u && isAdminEmail(u.email));
}
