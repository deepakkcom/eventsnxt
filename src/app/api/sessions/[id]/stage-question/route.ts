import { NextResponse } from "next/server";
import { asc, desc, eq, inArray, and } from "drizzle-orm";
import { db, handRaises, polls } from "@/db";
import { resolveStageAccess } from "@/lib/access";
import { publicQuestions } from "@/lib/qa";
import { currentPoll } from "@/lib/polls";
import { reactionTotals } from "@/lib/reactions";

/**
 * For people on stage: the "Next question", the current poll, reactions, and polls they can launch.
 * Hosts also get the top questions and raised hands.
 */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const url = new URL(req.url);
  const access = await resolveStageAccess(id, {
    host: url.searchParams.get("host") ?? undefined,
    speaker: url.searchParams.get("speaker") ?? undefined,
  });
  if (!access?.role || access.role === "attendee") return NextResponse.json({ error: "Not allowed" }, { status: 403 });
  const isHost = access.role === "host";
  const [pub, poll, launchable, hands] = await Promise.all([
    publicQuestions(id),
    currentPoll(id),
    db.select({ id: polls.id, question: polls.question, kind: polls.kind, status: polls.status }).from(polls).where(eq(polls.sessionId, id)).orderBy(asc(polls.createdAt)),
    isHost
      ? db
          .select({ id: handRaises.id, name: handRaises.name, status: handRaises.status })
          .from(handRaises)
          .where(and(eq(handRaises.sessionId, id), inArray(handRaises.status, ["raised", "invited"])))
          .orderBy(desc(handRaises.status), asc(handRaises.updatedAt))
      : Promise.resolve([]),
  ]);
  return NextResponse.json(
    {
      onStage: pub.onStage,
      queue: isHost ? pub.questions.filter((q) => q.status === "approved" && !q.onStage).slice(0, 20) : [],
      isHost,
      poll: poll.poll,
      polls: launchable,
      reactions: reactionTotals(id),
      hands,
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
