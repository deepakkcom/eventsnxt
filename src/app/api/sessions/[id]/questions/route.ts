import { NextResponse } from "next/server";
import { asc, eq } from "drizzle-orm";
import { db, sessionQuestions } from "@/db";
import { resolveStageAccess } from "@/lib/access";

/** Questions from broadcast viewers, for hosts and speakers on the stage. */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const url = new URL(req.url);
  const access = await resolveStageAccess(id, {
    host: url.searchParams.get("host") ?? undefined,
    speaker: url.searchParams.get("speaker") ?? undefined,
  });
  if (!access?.role || access.role === "attendee") return NextResponse.json({ error: "Not allowed" }, { status: 403 });

  const rows = await db
    .select({
      id: sessionQuestions.id,
      name: sessionQuestions.name,
      body: sessionQuestions.body,
      answered: sessionQuestions.answered,
      createdAt: sessionQuestions.createdAt,
    })
    .from(sessionQuestions)
    .where(eq(sessionQuestions.sessionId, id))
    .orderBy(asc(sessionQuestions.createdAt))
    .limit(500);
  return NextResponse.json({ questions: rows, canModerate: access.role === "host" });
}
