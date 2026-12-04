import { eq } from "drizzle-orm";
import { db, events } from "@/db";
import { assertMember, getUserId } from "@/lib/auth";
import { questionsForExport } from "@/lib/qa";

function cell(v: unknown) {
  let s = v == null ? "" : v instanceof Date ? v.toISOString() : String(v);
  if (/^[=+\-@]/.test(s)) s = `'${s}`;
  return `"${s.replace(/"/g, '""')}"`;
}

/** All questions and help requests (except hidden), for follow-up after the event. */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const userId = await getUserId();
  if (!userId) return new Response("Unauthorized", { status: 401 });
  const [event] = await db.select().from(events).where(eq(events.id, id)).limit(1);
  if (!event) return new Response("Not found", { status: 404 });
  try {
    await assertMember(userId, event.workspaceId, "view");
  } catch {
    return new Response("Forbidden", { status: 403 });
  }
  const rows = await questionsForExport(id);
  const header = ["session", "type", "status", "votes", "question", "asked_by", "anonymous", "answer", "answered_by", "asked_at"];
  const lines = rows.map(({ q, sessionTitle }) =>
    [sessionTitle, q.kind, q.status, q.votes, q.body, q.name, q.anonymous, q.answerText, q.answeredBy, q.createdAt].map(cell).join(","),
  );
  return new Response([header.join(","), ...lines].join("\n"), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${event.slug}-questions.csv"`,
    },
  });
}
