import { eq } from "drizzle-orm";
import { db, events, sessions } from "@/db";
import { createSpeakerKey } from "@/lib/livekit";
import { appUrl } from "@/lib/util";

export const dynamic = "force-dynamic";

/** Short speaker invite link: /s/<code> → the session's stage as a speaker. */
export async function GET(_req: Request, { params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  if (!/^[A-Za-z0-9]{6,20}$/.test(code)) return new Response("Link not found", { status: 404 });
  const [row] = await db
    .select({ id: sessions.id, slug: events.slug })
    .from(sessions)
    .innerJoin(events, eq(events.id, sessions.eventId))
    .where(eq(sessions.speakerCode, code))
    .limit(1);
  if (!row) {
    return new Response("This speaker link has been reset or the session was removed. Ask the organiser for a new link.", {
      status: 404,
      headers: { "Content-Type": "text/plain; charset=utf-8" },
    });
  }
  const key = await createSpeakerKey(row.id);
  return Response.redirect(`${appUrl()}/e/${row.slug}/live/${row.id}?speaker=${key}`, 302);
}
