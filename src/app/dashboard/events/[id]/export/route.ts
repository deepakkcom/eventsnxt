import { asc, eq } from "drizzle-orm";
import { db, events, registrations } from "@/db";
import { assertMember, getUserId } from "@/lib/auth";

function csvCell(v: unknown) {
  let s = v == null ? "" : v instanceof Date ? v.toISOString() : String(v);
  // Stop spreadsheet formula injection.
  if (/^[=+\-@]/.test(s)) s = `'${s}`;
  return `"${s.replace(/"/g, '""')}"`;
}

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

  const rows = await db.select().from(registrations).where(eq(registrations.eventId, id)).orderBy(asc(registrations.createdAt));
  const header = ["name", "email", "organization", "job_title", "status", "utm_source", "utm_medium", "utm_campaign", "referred_by", "registered_at", "attended_at"];
  const lines = rows.map((r) =>
    [r.name, r.email, r.organization, r.jobTitle, r.status, r.utmSource, r.utmMedium, r.utmCampaign, r.referredBy, r.createdAt, r.attendedAt]
      .map(csvCell)
      .join(","),
  );
  return new Response([header.join(","), ...lines].join("\n"), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${event.slug}-registrations.csv"`,
    },
  });
}
