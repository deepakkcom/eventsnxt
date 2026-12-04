import { NextResponse } from "next/server";
import { isNull, and, eq } from "drizzle-orm";
import { z } from "zod";
import { db, registrations } from "@/db";
import { resolveStageAccess } from "@/lib/access";
import { createLivekitToken, livekitConfigured } from "@/lib/livekit";

const body = z.object({
  sessionId: z.uuid(),
  roomId: z.uuid(),
  t: z.string().optional(),
  speaker: z.string().optional(),
  host: z.string().optional(),
  guest: z.string().optional(),
  displayName: z.string().trim().max(60).optional(),
});

export async function POST(req: Request) {
  if (!livekitConfigured()) {
    return NextResponse.json({ error: "Live video isn't configured yet (add LiveKit keys)." }, { status: 503 });
  }
  const parsed = body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Bad request" }, { status: 400 });
  const { sessionId, roomId, displayName, ...creds } = parsed.data;

  const access = await resolveStageAccess(sessionId, creds);
  if (!access || !access.role) return NextResponse.json({ error: "Not allowed to join" }, { status: 403 });

  // Broadcast mode: attendees watch the stream instead, keeping LiveKit for speakers only.
  if (access.role === "attendee" && access.session.muxPlaybackId && access.session.type !== "breakout") {
    return NextResponse.json({ error: "This session is broadcast: reload the page to watch the stream." }, { status: 409 });
  }

  const room = access.rooms.find((r) => r.id === roomId);
  if (!room) return NextResponse.json({ error: "Room not found" }, { status: 404 });

  // Hosts and speakers type their own name; attendees use their registered name.
  const name = access.role === "attendee" || access.guest ? access.name : displayName || access.name;

  const token = await createLivekitToken({
    roomId: room.id,
    identity: access.identity,
    name,
    role: access.role,
    sessionType: access.session.type,
  });

  if (access.registrationId) {
    await db
      .update(registrations)
      .set({ attendedAt: new Date() })
      .where(and(eq(registrations.id, access.registrationId), isNull(registrations.attendedAt)));
  }

  return NextResponse.json({ token, url: process.env.NEXT_PUBLIC_LIVEKIT_URL, role: access.role });
}
