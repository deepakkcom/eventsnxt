import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { db, handRaises, sessions } from "@/db";
import { attendeeExtras, attendeeForSession, moderationOn, publicQuestions } from "@/lib/qa";
import { currentPoll, myPollAnswer } from "@/lib/polls";
import { reactionTotals } from "@/lib/reactions";

/**
 * Everything an attendee's live panel needs in one request: questions, the current poll,
 * reaction totals and their raised-hand status.
 */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const t = new URL(req.url).searchParams.get("t");
  const reg = await attendeeForSession(id, t);
  if (!reg) return NextResponse.json({ error: "Not allowed" }, { status: 403 });
  const [pub, extras, mod, poll, hand, session] = await Promise.all([
    publicQuestions(id),
    attendeeExtras(id, reg.id),
    moderationOn(id),
    currentPoll(id),
    db.select({ status: handRaises.status }).from(handRaises).where(and(eq(handRaises.sessionId, id), eq(handRaises.registrationId, reg.id))).limit(1),
    db.select({ type: sessions.type }).from(sessions).where(eq(sessions.id, id)).limit(1),
  ]);
  return NextResponse.json(
    {
      moderated: mod?.moderated ?? false,
      open: mod?.eventStatus === "live",
      questions: pub.questions,
      onStage: pub.onStage,
      ...extras,
      poll: poll.poll,
      myAnswer: poll.poll ? await myPollAnswer(poll.poll.id, reg.id) : null,
      leaderboard: poll.board,
      reactions: reactionTotals(id),
      hand: hand[0]?.status ?? null,
      canRaiseHand: session[0]?.type !== "breakout",
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
