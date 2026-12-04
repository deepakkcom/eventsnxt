"use server";

import { and, eq, ne } from "drizzle-orm";
import { z } from "zod";
import { db, events, handRaises, pollResponses, polls, rooms, sessions } from "@/db";
import { assertMember, getUserId } from "@/lib/auth";
import { removeFromRoom, setRoomLayout, verifySpeakerKey } from "@/lib/livekit";
import { isStageLayout, type StageLayout } from "@/lib/stage-layout";
import { shortCode } from "@/lib/util";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { attendeeForSession } from "@/lib/qa";
import { invalidatePolls } from "@/lib/polls";
import { addReaction } from "@/lib/reactions";
import { validAnswer, type PollKind } from "@/lib/poll-results";
import type { Capability } from "@/lib/permissions";

export type LiveResult = { ok: true } | { ok: false; error: string };
type Creds = { host?: string; speaker?: string };

async function isTeam(sessionId: string, cap: Capability) {
  const userId = await getUserId();
  if (!userId) return false;
  const [row] = await db
    .select({ workspaceId: events.workspaceId })
    .from(sessions)
    .innerJoin(events, eq(events.id, sessions.eventId))
    .where(eq(sessions.id, sessionId))
    .limit(1);
  if (!row) return false;
  try {
    await assertMember(userId, row.workspaceId, cap);
    return true;
  } catch {
    return false;
  }
}

/** Moderators, hosts (producers/organizers) or speakers with a valid invite link. */
async function canRunPolls(sessionId: string, creds: Creds) {
  if (creds.speaker && (await verifySpeakerKey(creds.speaker, sessionId))) return true;
  return (await isTeam(sessionId, "moderate")) || (await isTeam(sessionId, "run_stage"));
}

/* ---------- Polls ---------- */

const pollSchema = z.object({
  question: z.string().trim().min(2).max(300),
  kind: z.enum(["single", "multiple", "rating", "nps", "word_cloud", "open_text", "quiz"]),
  options: z.string().default(""),
  correct: z.coerce.number().int().min(1).max(8).optional(),
  showResults: z.enum(["live", "after_close", "hidden"]).default("live"),
});

/** Prepare a poll (as a draft). */
export async function createPoll(sessionId: string, formData: FormData): Promise<LiveResult> {
  if (!(await isTeam(sessionId, "moderate"))) return { ok: false, error: "Your role can't create polls." };
  const parsed = pollSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { ok: false, error: "Add a question." };
  const d = parsed.data;
  const needsOptions = d.kind === "single" || d.kind === "multiple" || d.kind === "quiz";
  const options = needsOptions ? d.options.split("\n").map((o) => o.trim()).filter(Boolean).slice(0, 8) : [];
  if (needsOptions && options.length < 2) return { ok: false, error: "Add at least 2 choices, one per line." };
  if (d.kind === "quiz" && (!d.correct || d.correct > options.length)) return { ok: false, error: "Pick which choice is correct." };
  await db.insert(polls).values({
    sessionId,
    question: d.question,
    kind: d.kind,
    options,
    correctIndex: d.kind === "quiz" ? d.correct! - 1 : null,
    // Quizzes show the answer only when closed; open text answers are only for the team.
    showResults: d.kind === "open_text" ? "hidden" : d.kind === "quiz" && d.showResults === "live" ? "after_close" : d.showResults,
  });
  return { ok: true };
}

export async function deletePoll(sessionId: string, pollId: string): Promise<LiveResult> {
  if (!(await isTeam(sessionId, "moderate"))) return { ok: false, error: "Not allowed" };
  await db.delete(polls).where(and(eq(polls.id, pollId), eq(polls.sessionId, sessionId), ne(polls.status, "open")));
  invalidatePolls(sessionId);
  return { ok: true };
}

/** Launch or close a poll. Only one poll is open at a time. */
export async function setPollStatus(sessionId: string, pollId: string, status: "open" | "closed", creds: Creds = {}): Promise<LiveResult> {
  if (!(await canRunPolls(sessionId, creds))) return { ok: false, error: "Not allowed" };
  const now = new Date();
  if (status === "open") {
    await db.update(polls).set({ status: "closed", closedAt: now }).where(and(eq(polls.sessionId, sessionId), eq(polls.status, "open")));
    await db.update(polls).set({ status: "open", openedAt: now, closedAt: null }).where(and(eq(polls.id, pollId), eq(polls.sessionId, sessionId)));
  } else {
    await db.update(polls).set({ status: "closed", closedAt: now }).where(and(eq(polls.id, pollId), eq(polls.sessionId, sessionId)));
  }
  invalidatePolls(sessionId);
  return { ok: true };
}

/** An attendee answers the open poll (they can change their answer while it's open). */
export async function answerPoll(sessionId: string, accessToken: string, pollId: string, raw: unknown): Promise<LiveResult> {
  const reg = await attendeeForSession(sessionId, accessToken);
  if (!reg) return { ok: false, error: "Your join link isn't valid." };
  const [p] = await db.select().from(polls).where(and(eq(polls.id, pollId), eq(polls.sessionId, sessionId))).limit(1);
  if (!p || p.status !== "open") return { ok: false, error: "This poll has closed." };
  const answer = validAnswer(p.kind as PollKind, p.options, raw);
  if (answer === null) return { ok: false, error: "Choose an answer." };
  await db
    .insert(pollResponses)
    .values({ pollId, registrationId: reg.id, name: reg.name, answer })
    .onConflictDoUpdate({ target: [pollResponses.pollId, pollResponses.registrationId], set: { answer, createdAt: new Date() } });
  invalidatePolls(sessionId);
  return { ok: true };
}

/* ---------- Reactions ---------- */

export async function react(sessionId: string, accessToken: string, emoji: string): Promise<LiveResult> {
  const reg = await attendeeForSession(sessionId, accessToken);
  if (!reg) return { ok: false, error: "Not allowed" };
  addReaction(sessionId, reg.id, emoji);
  return { ok: true };
}

/* ---------- Raise hand / bring on stage ---------- */

export async function raiseHand(sessionId: string, accessToken: string, raise: boolean): Promise<LiveResult> {
  const reg = await attendeeForSession(sessionId, accessToken);
  if (!reg) return { ok: false, error: "Not allowed" };
  const [s] = await db.select({ type: sessions.type }).from(sessions).where(eq(sessions.id, sessionId)).limit(1);
  if (!s || s.type === "breakout") return { ok: false, error: "Not available here" };
  if (raise) {
    await db
      .insert(handRaises)
      .values({ sessionId, registrationId: reg.id, name: reg.name })
      .onConflictDoUpdate({ target: [handRaises.sessionId, handRaises.registrationId], set: { status: "raised", updatedAt: new Date() } });
  } else {
    await db
      .update(handRaises)
      .set({ status: "lowered", updatedAt: new Date() })
      .where(and(eq(handRaises.sessionId, sessionId), eq(handRaises.registrationId, reg.id), eq(handRaises.status, "raised")));
  }
  return { ok: true };
}

/** Host: invite a raised hand on stage (they join with camera and mic) or take them off stage. */
export async function setHand(sessionId: string, handId: string, action: "invite" | "lower"): Promise<LiveResult> {
  if (!(await isTeam(sessionId, "run_stage"))) return { ok: false, error: "Only hosts can bring people on stage." };
  const [h] = await db.select().from(handRaises).where(and(eq(handRaises.id, handId), eq(handRaises.sessionId, sessionId))).limit(1);
  if (!h) return { ok: false, error: "Not found" };
  await db
    .update(handRaises)
    .set({ status: action === "invite" ? "invited" : "lowered", updatedAt: new Date() })
    .where(eq(handRaises.id, handId));
  if (action === "lower" && h.status === "invited") {
    const [stage] = await db.select().from(rooms).where(eq(rooms.sessionId, sessionId)).limit(1);
    if (stage) await removeFromRoom(stage.id, `att-${h.registrationId}`);
  }
  return { ok: true };
}

/**
 * The attendee leaves the stage (or declines the invitation): their hand is lowered and their
 * speaker connection is closed, so their video disappears for everyone straight away.
 */
export async function leaveStage(sessionId: string, accessToken: string): Promise<LiveResult> {
  const reg = await attendeeForSession(sessionId, accessToken);
  if (!reg) return { ok: false, error: "Not allowed" };
  const [h] = await db.select().from(handRaises).where(and(eq(handRaises.sessionId, sessionId), eq(handRaises.registrationId, reg.id))).limit(1);
  if (!h) return { ok: true };
  await db.update(handRaises).set({ status: "lowered", updatedAt: new Date() }).where(eq(handRaises.id, h.id));
  if (h.status === "invited") {
    const [stage] = await db.select().from(rooms).where(eq(rooms.sessionId, sessionId)).limit(1);
    if (stage) await removeFromRoom(stage.id, `att-${reg.id}`);
  }
  return { ok: true };
}

/**
 * Host/producer: choose the stage layout. It switches instantly for everyone on the stage
 * and in the broadcast (via LiveKit room metadata), and is saved for people who join later.
 */
export async function setStageLayout(sessionId: string, layout: StageLayout, spotlight: string | null = null): Promise<LiveResult> {
  if (!isStageLayout(layout)) return { ok: false, error: "Unknown layout" };
  if (layout === "spotlight" && !spotlight) return { ok: false, error: "Choose who to put in the spotlight." };
  const userId = await getUserId();
  if (!userId) return { ok: false, error: "Not signed in" };
  const [row] = await db
    .select({ workspaceId: events.workspaceId })
    .from(sessions)
    .innerJoin(events, eq(events.id, sessions.eventId))
    .where(eq(sessions.id, sessionId))
    .limit(1);
  if (!row) return { ok: false, error: "Session not found" };
  try {
    await assertMember(userId, row.workspaceId, "run_stage");
  } catch {
    return { ok: false, error: "Only hosts and producers can change the layout." };
  }
  const spot = layout === "spotlight" ? spotlight!.slice(0, 200) : null;
  await db.update(sessions).set({ stageLayout: layout, spotlightIdentity: spot }).where(eq(sessions.id, sessionId));
  const [stage] = await db.select({ id: rooms.id }).from(rooms).where(eq(rooms.sessionId, sessionId)).limit(1);
  if (stage) await setRoomLayout(stage.id, { layout, spotlight: spot });
  return { ok: true };
}

/** Organiser: replace a session's speaker link, so the old one stops working. */
export async function resetSpeakerLink(eventId: string, sessionId: string) {
  const userId = await getUserId();
  if (!userId) redirect("/login");
  const [row] = await db
    .select({ workspaceId: events.workspaceId })
    .from(sessions)
    .innerJoin(events, eq(events.id, sessions.eventId))
    .where(and(eq(sessions.id, sessionId), eq(sessions.eventId, eventId)))
    .limit(1);
  if (!row) redirect(`/dashboard/events/${eventId}`);
  await assertMember(userId, row.workspaceId, "run_stage");
  await db.update(sessions).set({ speakerCode: shortCode() }).where(eq(sessions.id, sessionId));
  revalidatePath(`/dashboard/events/${eventId}`);
  redirect(`/dashboard/events/${eventId}?linkReset=1`);
}
