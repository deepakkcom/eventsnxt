import { NextResponse } from "next/server";
import { resolveStageAccess } from "@/lib/access";
import { publicQuestions } from "@/lib/qa";

/**
 * For people on stage: the question the moderators sent ("Next question").
 * Hosts also get the top approved questions so they can send one themselves.
 */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const url = new URL(req.url);
  const access = await resolveStageAccess(id, {
    host: url.searchParams.get("host") ?? undefined,
    speaker: url.searchParams.get("speaker") ?? undefined,
  });
  if (!access?.role || access.role === "attendee") return NextResponse.json({ error: "Not allowed" }, { status: 403 });
  const pub = await publicQuestions(id);
  return NextResponse.json(
    {
      onStage: pub.onStage,
      queue: access.role === "host" ? pub.questions.filter((q) => q.status === "approved" && !q.onStage).slice(0, 20) : [],
      isHost: access.role === "host",
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
