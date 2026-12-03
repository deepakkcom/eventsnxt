import Link from "next/link";
import { notFound } from "next/navigation";
import { and, eq } from "drizzle-orm";
import { db, sessions } from "@/db";
import { getAttendee, getPublicEvent } from "@/lib/public";
import { fmtDateTime } from "@/lib/util";
import KeynotePlayer from "@/components/KeynotePlayer";

/** Replay of a broadcast session, for registered attendees, until the replay period ends. */
export default async function ReplayPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string; sessionId: string }>;
  searchParams: Promise<{ t?: string }>;
}) {
  const { slug, sessionId } = await params;
  const { t } = await searchParams;
  const data = await getPublicEvent(slug);
  if (!data) notFound();
  const attendee = await getAttendee(data.event.id, t);
  const [s] = await db.select().from(sessions).where(and(eq(sessions.id, sessionId), eq(sessions.eventId, data.event.id))).limit(1);
  if (!s) notFound();

  const available = Boolean(s.replayPlaybackId && s.replayUntil && s.replayUntil.getTime() > Date.now());
  const back = t ? `/e/${slug}/join?t=${t}` : `/e/${slug}`;

  if (!attendee || !available) {
    return (
      <main className="mx-auto max-w-lg px-6 py-20 text-center">
        <div className="card">
          <h1 className="text-xl font-bold">{!attendee ? "Use your personal link to watch" : "This replay isn't available"}</h1>
          <p className="mt-2 text-slate-600">
            {!attendee ? "Open the link from your registration email." : "It may not be published yet, or its replay period has ended."}
          </p>
          <Link href={back} className="btn-primary mt-6">Back</Link>
        </div>
      </main>
    );
  }

  return (
    <div className="min-h-screen bg-slate-950 text-slate-200">
      <header className="flex items-center justify-between border-b border-slate-800 px-4 py-2 text-sm">
        <div><span className="font-semibold text-white">{s.title}</span> <span className="ml-2 text-slate-500">Replay</span></div>
        <Link href={back} className="hover:text-white">Back to event</Link>
      </header>
      <main className="mx-auto max-w-5xl p-4">
        <KeynotePlayer playbackId={s.replayPlaybackId!} title={`${s.title} (replay)`} onDemand />
        <p className="mt-3 text-sm text-slate-400">
          {data.event.title} · recorded {fmtDateTime(s.startsAt, data.event.timezone)} · available until{" "}
          {s.replayUntil!.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}
        </p>
      </main>
    </div>
  );
}
