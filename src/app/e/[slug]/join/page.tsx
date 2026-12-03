import Link from "next/link";
import { notFound } from "next/navigation";
import { getAttendee, getPublicEvent } from "@/lib/public";
import { fmtDateTime } from "@/lib/util";
import AutoRefresh from "@/components/AutoRefresh";

/** The attendee's personal lobby: the agenda with a join button for each session. */
export default async function Lobby({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ t?: string }>;
}) {
  const { slug } = await params;
  const { t } = await searchParams;
  const data = await getPublicEvent(slug);
  if (!data) notFound();
  const attendee = await getAttendee(data.event.id, t);

  if (!attendee) {
    return (
      <main className="mx-auto max-w-lg px-6 py-20 text-center">
        <div className="card">
          <h1 className="text-xl font-bold">This join link isn&apos;t valid</h1>
          <p className="mt-2 text-slate-600">Use the link from your registration email, or register first.</p>
          <Link href={`/e/${slug}`} className="btn-primary mt-6">Go to event page</Link>
        </div>
      </main>
    );
  }

  const { event, agenda } = data;
  const now = Date.now();

  return (
    <main className="mx-auto max-w-3xl px-6 py-12">
      <p className="text-sm text-slate-500">Welcome, {attendee.name}</p>
      <h1 className="text-3xl font-bold">{event.title}</h1>
      <p className="mt-1 text-slate-600">{fmtDateTime(event.startsAt, event.timezone)} ({event.timezone})</p>
      {event.status !== "live" && (
        <>
          <AutoRefresh seconds={15} />
          <p className="mt-4 rounded-lg bg-amber-50 p-3 text-sm text-amber-800">
            Sessions open when the organizer starts the event. This page updates by itself, so you can keep it open.
          </p>
        </>
      )}
      <div className="mt-8 space-y-3">
        {agenda.map((s) => {
          const ended = s.endsAt.getTime() < now;
          return (
            <div key={s.id} className="card flex items-center justify-between gap-4">
              <div>
                <p className="text-xs text-slate-500">
                  {fmtDateTime(s.startsAt, event.timezone)} · <span className="capitalize">{s.type}</span> · {s.track}
                </p>
                <h2 className="font-semibold">{s.title}</h2>
                {s.speakers && <p className="text-sm text-slate-600">{s.speakers}</p>}
              </div>
              {s.replayPlaybackId && s.replayUntil && s.replayUntil.getTime() > now && (ended || event.status === "ended") ? (
                <Link href={`/e/${slug}/replay/${s.id}?t=${t}`} className="btn-secondary shrink-0">Watch replay</Link>
              ) : event.status === "live" && !ended ? (
                <Link href={`/e/${slug}/live/${s.id}?t=${t}`} className="btn-primary shrink-0">Join</Link>
              ) : (
                <span className="text-sm text-slate-400">{ended || event.status === "ended" ? "Ended" : "Not open yet"}</span>
              )}
            </div>
          );
        })}
      </div>
    </main>
  );
}
