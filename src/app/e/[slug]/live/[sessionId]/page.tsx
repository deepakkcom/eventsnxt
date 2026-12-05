import Link from "next/link";
import { notFound } from "next/navigation";
import { resolveStageAccess } from "@/lib/access";
import LiveStage from "@/components/LiveStage";
import BroadcastViewer from "@/components/BroadcastViewer";
import BroadcastControls from "@/components/BroadcastControls";
import StageQAPanel from "@/components/StageQAPanel";
import AttendeeQA from "@/components/AttendeeQA";
import { ReactionsOverlay, ReactionsProvider } from "@/components/Reactions";
import Notice from "@/components/Notice";
import AutoRefresh from "@/components/AutoRefresh";
import { eq } from "drizzle-orm";
import { db, streamTargets } from "@/db";
import { STREAM_PLATFORMS } from "@/lib/stream-platforms";
import { isStageLayout } from "@/lib/stage-layout";

type Props = {
  params: Promise<{ slug: string; sessionId: string }>;
  searchParams: Promise<{ t?: string; speaker?: string; host?: string; guest?: string; room?: string; moved?: string; left?: string }>;
};

export default async function LivePage({ params, searchParams }: Props) {
  const { slug, sessionId } = await params;
  const { room: roomParam, moved, left, ...creds } = await searchParams;
  const notice = moved
    ? "The host moved you back to the audience. Thanks for speaking!"
    : left
      ? "You've left the stage. You're back in the audience."
      : null;

  const access = await resolveStageAccess(sessionId, creds);
  if (!access || access.event.slug !== slug) notFound();

  if (!access.role) {
    return (
      <main className="mx-auto max-w-lg px-6 py-20 text-center">
        <div className="card">
          <h1 className="text-xl font-bold">You can&apos;t join this session yet</h1>
          <p className="mt-2 text-slate-600">
            Use your personal link from the registration email. Sessions open when the organizer starts the event.
          </p>
          <Link href={`/e/${slug}`} className="btn-primary mt-6">Event page</Link>
        </div>
      </main>
    );
  }

  const { session, event, role, rooms } = access;
  const qs = new URLSearchParams(Object.entries(creds).filter(([, v]) => v) as [string, string][]);
  const isGuest = Boolean(access.guest);
  const audienceHref = `/e/${slug}/live/${session.id}?t=${creds.t}`;
  const lobbyHref = creds.t
      ? `/e/${slug}/join?t=${creds.t}`
      : `/dashboard/events/${event.id}`;
  const onStageHref = creds.t ? `/e/${slug}/live/${session.id}?t=${creds.t}&guest=1` : undefined;

  const header = (
    <header className="flex items-center justify-between border-b border-slate-800 bg-slate-950 px-4 py-2 text-sm text-slate-300 phone-landscape:py-1">
      <div>
        <span className="font-semibold text-white">{session.title}</span>
        <span className="ml-2 capitalize text-slate-500">{session.type}</span>
      </div>
      <div className="flex items-center gap-3">
        <span className={`rounded px-2 py-0.5 text-xs capitalize ${isGuest ? "bg-green-700 text-white" : "bg-slate-800"}`}>{isGuest ? "Guest speaker" : role}</span>
        <a href={role === "host" ? "/help/going-live" : "/help/camera-microphone"} target="_blank" className="hidden hover:text-white sm:inline">
          Help
        </a>
        {!isGuest && <Link href={lobbyHref} className="hover:text-white">Leave</Link>}
      </div>
    </header>
  );

  const broadcastMode = Boolean(session.muxPlaybackId) && session.type !== "breakout";
  const broadcasting = Boolean(session.egressId);
  /** What attendees see: a test broadcast stays hidden from them. */
  const attendeeBroadcasting = broadcasting && !session.broadcastTest;
  const alsoTo =
    access.role === "host" && session.muxLiveStreamId
      ? (await db.select({ platform: streamTargets.platform, label: streamTargets.label }).from(streamTargets).where(eq(streamTargets.sessionId, session.id))).map(
          (t) => t.label || STREAM_PLATFORMS[t.platform].label,
        )
      : [];

  // Broadcast mode: attendees watch the stream (no LiveKit connection, so no 1,000-viewer cap) and send questions.
  if (broadcastMode && role === "attendee" && creds.t) {
    return (
      <ReactionsProvider>
        <div className="min-h-screen bg-slate-950">
          {header}
          {notice && <Notice text={notice} />}
          <AutoRefresh seconds={20} />
          <BroadcastViewer
            sessionId={session.id}
            accessToken={creds.t}
            playbackId={session.muxPlaybackId!}
            title={session.title}
            broadcasting={attendeeBroadcasting}
            onStageHref={onStageHref}
          />
        </div>
      </ReactionsProvider>
    );
  }

  // Breakouts: pick a room first.
  if (session.type === "breakout") {
    const current = rooms.find((r) => r.id === roomParam);
    if (!current) {
      return (
        <div className="min-h-screen bg-slate-950 text-white">
          {header}
          <main className="mx-auto max-w-3xl p-6">
            <h1 className="text-2xl font-bold">Choose a breakout room</h1>
            <div className="mt-6 grid gap-3 sm:grid-cols-2">
              {rooms.map((r) => {
                const q = new URLSearchParams(qs);
                q.set("room", r.id);
                return (
                  <Link key={r.id} href={`?${q}`} className="rounded-xl border border-slate-700 p-5 hover:border-indigo-400">
                    <p className="font-semibold">{r.name}</p>
                    <p className="text-sm text-slate-400">Up to {r.capacity} people</p>
                  </Link>
                );
              })}
            </div>
          </main>
        </div>
      );
    }
    const back = new URLSearchParams(qs);
    return (
      <div className="flex h-screen flex-col bg-slate-950">
        {header}
        <div className="flex items-center gap-3 bg-slate-900 px-4 py-1 text-xs text-slate-400">
          <span>{current.name}</span>
          <Link href={`?${back}`} className="text-indigo-300">Switch room</Link>
        </div>
        <div className="flex-1">
          <LiveStage key={current.id} sessionId={session.id} roomId={current.id} creds={creds} askName={role !== "attendee"} />
        </div>
      </div>
    );
  }

  // Webinar, panel or keynote stage. In broadcast mode, hosts get Start/Stop. Everyone on stage sees questions,
  // polls and reactions; attendees get Q&A, polls, reactions and raise hand. Invited guests join as speakers.
  const stage = rooms[0];
  return (
    <ReactionsProvider>
      <div className="flex h-screen flex-col bg-slate-950">
        {header}
        {notice && <Notice text={notice} />}
        {broadcastMode && role === "host" && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 bg-slate-900 px-4 py-2 text-xs text-slate-400">
            <span className="hidden md:inline">Broadcast mode: attendees watch the stream; their questions reach you through the moderators.</span>
            <BroadcastControls
              sessionId={session.id}
              broadcasting={broadcasting}
              test={session.broadcastTest}
              eventLive={event.status === "live"}
              playbackId={session.muxPlaybackId!}
              alsoTo={alsoTo}
            />
          </div>
        )}
        {/* Upright phones: stage on top, questions panel below. Laptops and sideways phones: side by side. */}
        <div className="flex min-h-0 flex-1 flex-col lg:flex-row phone-landscape:flex-row">
          <div className="relative min-h-0 min-w-0 flex-1">
            {stage ? (
              <LiveStage
                sessionId={session.id}
                roomId={stage.id}
                creds={creds}
                askName={role !== "attendee" && !isGuest}
                layout="stage"
                guest={isGuest ? { audienceHref } : undefined}
                stageLayout={{
                  layout: isStageLayout(session.stageLayout) ? session.stageLayout : "speaker",
                  spotlight: session.spotlightIdentity,
                }}
              />
            ) : (
              <p className="p-8 text-slate-400">This session has no stage room.</p>
            )}
            <ReactionsOverlay />
          </div>
          {isGuest ? null : role !== "attendee" ? (
            <StageQAPanel
              sessionId={session.id}
              creds={{ host: creds.host, speaker: creds.speaker }}
              moderationUrl={role === "host" ? `/dashboard/events/${event.id}/qa?session=${session.id}` : undefined}
            />
          ) : creds.t ? (
            <div className="h-[45vh] w-full shrink-0 p-2 lg:h-auto lg:w-80 phone-landscape:h-auto phone-landscape:w-72">
              <AttendeeQA sessionId={session.id} accessToken={creds.t} onStageHref={onStageHref} />
            </div>
          ) : null}
        </div>
      </div>
    </ReactionsProvider>
  );
}
