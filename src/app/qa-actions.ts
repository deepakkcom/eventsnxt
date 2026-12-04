"use server";

import { and, count, eq, gt, isNotNull, sql } from "drizzle-orm";
import { z } from "zod";
import { db, events, questionVotes, sessionQuestions, sessions, users } from "@/db";
import { assertMember, getUserId } from "@/lib/auth";
import { verifySpeakerKey } from "@/lib/livekit";
import { attendeeForSession, invalidateQuestions, moderationOn } from "@/lib/qa";
import type { Capability } from "@/lib/permissions";

export type QAResult = { ok: true } | { ok: false; error: string };

/* ---------- Attendees ---------- */

const askSchema = z.object({
  body: z.string().trim().min(2).max(500),
  kind: z.enum(["question", "help"]).default("question"),
  anonymous: z.string().optional(),
});

/** An attendee asks a question (or asks the help desk for help). */
export async function askQuestion(sessionId: string, accessToken: string, formData: FormData): Promise<QAResult> {
  const parsed = askSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { ok: false, error: "Type your message (2–500 characters)." };
  const reg = await attendeeForSession(sessionId, accessToken);
  if (!reg) return { ok: false, error: "Your join link isn't valid." };
  const mod = await moderationOn(sessionId);
  if (!mod || mod.eventStatus !== "live") return { ok: false, error: "Questions are closed." };

  const [{ n }] = await db
    .select({ n: count() })
    .from(sessionQuestions)
    .where(and(eq(sessionQuestions.registrationId, reg.id), gt(sessionQuestions.createdAt, new Date(Date.now() - 60_000))));
  if (n >= 3) return { ok: false, error: "Please wait a moment before sending another." };

  const kind = parsed.data.kind;
  await db.insert(sessionQuestions).values({
    sessionId,
    registrationId: reg.id,
    name: reg.name,
    body: parsed.data.body,
    kind,
    anonymous: kind === "question" && parsed.data.anonymous === "on",
    // Help requests are always private; questions skip review when the plan has no moderation.
    status: kind === "question" && !mod.moderated ? "approved" : "pending",
  });
  invalidateQuestions(sessionId);
  return { ok: true };
}

/** Toggle an upvote. */
export async function voteQuestion(sessionId: string, accessToken: string, questionId: string): Promise<QAResult> {
  const reg = await attendeeForSession(sessionId, accessToken);
  if (!reg) return { ok: false, error: "Your join link isn't valid." };
  const [q] = await db
    .select({ id: sessionQuestions.id })
    .from(sessionQuestions)
    .where(and(eq(sessionQuestions.id, questionId), eq(sessionQuestions.sessionId, sessionId), eq(sessionQuestions.status, "approved")))
    .limit(1);
  if (!q) return { ok: false, error: "Voting has closed for this question." };

  const removed = await db
    .delete(questionVotes)
    .where(and(eq(questionVotes.questionId, questionId), eq(questionVotes.registrationId, reg.id)))
    .returning({ id: questionVotes.questionId });
  if (removed[0]) {
    await db.update(sessionQuestions).set({ votes: sql`greatest(${sessionQuestions.votes} - 1, 0)` }).where(eq(sessionQuestions.id, questionId));
  } else {
    const added = await db.insert(questionVotes).values({ questionId, registrationId: reg.id }).onConflictDoNothing().returning({ id: questionVotes.questionId });
    if (added[0]) await db.update(sessionQuestions).set({ votes: sql`${sessionQuestions.votes} + 1` }).where(eq(sessionQuestions.id, questionId));
  }
  invalidateQuestions(sessionId);
  return { ok: true };
}

/* ---------- Team: moderators, help desk, producers ---------- */

async function teamMember(sessionId: string, cap: Capability) {
  const userId = await getUserId();
  if (!userId) throw new Error("Not signed in");
  const [row] = await db
    .select({ workspaceId: events.workspaceId })
    .from(sessions)
    .innerJoin(events, eq(events.id, sessions.eventId))
    .where(eq(sessions.id, sessionId))
    .limit(1);
  if (!row) throw new Error("Session not found");
  await assertMember(userId, row.workspaceId, cap);
  return userId;
}

async function loadQ(sessionId: string, questionId: string) {
  const [q] = await db
    .select()
    .from(sessionQuestions)
    .where(and(eq(sessionQuestions.id, questionId), eq(sessionQuestions.sessionId, sessionId)))
    .limit(1);
  if (!q) throw new Error("Question not found");
  return q;
}

/** Approve, hide or restore a question. */
export async function setQuestionStatus(sessionId: string, questionId: string, status: "approved" | "hidden" | "pending"): Promise<QAResult> {
  const q = await loadQ(sessionId, questionId);
  await teamMember(sessionId, q.kind === "help" ? "helpdesk" : "moderate");
  await db
    .update(sessionQuestions)
    .set({ status, onStageAt: status === "approved" ? q.onStageAt : null, updatedAt: new Date() })
    .where(eq(sessionQuestions.id, questionId));
  invalidateQuestions(sessionId);
  return { ok: true };
}

/** Answer in writing: public for questions, private for help requests. */
export async function answerInText(sessionId: string, questionId: string, text: string): Promise<QAResult> {
  const q = await loadQ(sessionId, questionId);
  const userId = await teamMember(sessionId, q.kind === "help" ? "helpdesk" : "moderate");
  const [me] = await db.select({ name: users.name }).from(users).where(eq(users.id, userId)).limit(1);
  const answeredBy = me?.name ?? "Moderator";
  const body = text.trim().slice(0, 2000);
  if (body.length < 1) return { ok: false, error: "Type an answer." };
  await db
    .update(sessionQuestions)
    .set({ status: "answered", answerText: body, answeredBy: answeredBy.slice(0, 80), onStageAt: null, updatedAt: new Date() })
    .where(eq(sessionQuestions.id, questionId));
  invalidateQuestions(sessionId);
  return { ok: true };
}

/** Merge a duplicate into another question: votes move across and the duplicate is hidden. */
export async function mergeQuestion(sessionId: string, questionId: string, intoId: string): Promise<QAResult> {
  if (questionId === intoId) return { ok: false, error: "Pick a different question." };
  await teamMember(sessionId, "moderate");
  const dup = await loadQ(sessionId, questionId);
  const target = await loadQ(sessionId, intoId);
  await db
    .update(sessionQuestions)
    .set({ votes: target.votes + dup.votes + 1, status: target.status === "pending" ? "approved" : target.status, updatedAt: new Date() })
    .where(eq(sessionQuestions.id, intoId));
  await db
    .update(sessionQuestions)
    .set({ status: "hidden", mergedIntoId: intoId, onStageAt: null, updatedAt: new Date() })
    .where(eq(sessionQuestions.id, questionId));
  invalidateQuestions(sessionId);
  return { ok: true };
}

/** Send a question to the speakers' "Next question" card (replaces the current one), or clear it. */
export async function pushToStage(sessionId: string, questionId: string | null): Promise<QAResult> {
  await teamMember(sessionId, "moderate");
  await db.update(sessionQuestions).set({ onStageAt: null }).where(and(eq(sessionQuestions.sessionId, sessionId), isNotNull(sessionQuestions.onStageAt)));
  if (questionId) {
    const q = await loadQ(sessionId, questionId);
    await db
      .update(sessionQuestions)
      .set({ onStageAt: new Date(), status: q.status === "pending" ? "approved" : q.status, updatedAt: new Date() })
      .where(eq(sessionQuestions.id, questionId));
  }
  invalidateQuestions(sessionId);
  return { ok: true };
}

/* ---------- Stage: speakers and hosts ---------- */

/** Speaker or host marks the on-stage question as answered live. */
export async function answeredLive(sessionId: string, creds: { host?: string; speaker?: string }): Promise<QAResult> {
  let allowed = false;
  if (creds.speaker) allowed = await verifySpeakerKey(creds.speaker, sessionId);
  if (!allowed) {
    try {
      await teamMember(sessionId, "run_stage");
      allowed = true;
    } catch {
      /* not a host */
    }
  }
  if (!allowed) return { ok: false, error: "Not allowed" };
  await db
    .update(sessionQuestions)
    .set({ status: "answered", answeredBy: "Answered live", onStageAt: null, updatedAt: new Date() })
    .where(and(eq(sessionQuestions.sessionId, sessionId), isNotNull(sessionQuestions.onStageAt)));
  invalidateQuestions(sessionId);
  return { ok: true };
}
