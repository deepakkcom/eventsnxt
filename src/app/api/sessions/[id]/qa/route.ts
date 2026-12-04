import { NextResponse } from "next/server";
import { attendeeExtras, attendeeForSession, moderationOn, publicQuestions } from "@/lib/qa";

/** Attendee Q&A view: public questions (cached) plus the attendee's own items. */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const t = new URL(req.url).searchParams.get("t");
  const reg = await attendeeForSession(id, t);
  if (!reg) return NextResponse.json({ error: "Not allowed" }, { status: 403 });
  const [pub, extras, mod] = await Promise.all([publicQuestions(id), attendeeExtras(id, reg.id), moderationOn(id)]);
  return NextResponse.json(
    { moderated: mod?.moderated ?? false, open: mod?.eventStatus === "live", questions: pub.questions, onStage: pub.onStage, ...extras },
    { headers: { "Cache-Control": "no-store" } },
  );
}
