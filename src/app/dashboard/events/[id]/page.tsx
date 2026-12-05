import Link from "next/link";
import { notFound } from "next/navigation";
import { and, asc, desc, eq, inArray, isNull } from "drizzle-orm";
import { db, events, registrations, rooms, sessions, streamTargets, workspaces } from "@/db";
import { assertMember, requireUser } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { MUX_RTMP_URL, simulcastStatuses } from "@/lib/mux";
import { maskKey, STREAM_PLATFORMS } from "@/lib/stream-platforms";
import { isAdminEmail } from "@/lib/admin";
import { addStreamTarget, removeStreamTarget } from "@/app/stream-actions";
import StreamTargetForm from "@/components/StreamTargetForm";
import CopyButton from "@/components/CopyButton";
import AutoRefresh from "@/components/AutoRefresh";
import { resetSpeakerLink } from "@/app/live-actions";
import { shortCode } from "@/lib/util";
import { appUrl, fmtDateTime, toLocalInput } from "@/lib/util";
import SessionFormatFields from "@/components/SessionFormatFields";
import {
  addBreakoutRoom,
  addSession,
  deleteSession,
  enableBroadcast,
  disableBroadcast,
  publishReplay,
  removeReplay,
  setEventStatus,
  setRegistrationStatus,
} from "@/app/actions";

const TYPE_HELP: Record<string, string> = {
  webinar: "Presenters on stage, audience watches and chats",
  panel: "Several speakers + moderator, audience watches and chats",
  keynote: "Main-stage talk, ideal for broadcast mode",
  breakout: "Parallel rooms where everyone can talk",
};

type Status = "draft" | "published" | "live" | "ended";
const NEXT_STEPS: Record<Status, [Status, string][]> = {
  draft: [["published", "Publish & open registration"]],
  published: [["live", "Go live"], ["draft", "Unpublish"]],
  live: [["ended", "End event"]],
  ended: [["published", "Reopen"]],
};

export default async function EventAdmin({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ error?: string; streamSaved?: string }>;
}) {
  const { id } = await params;
  const { error } = await searchParams;
  const { user } = await requireUser();

  const [event] = await db.select().from(events).where(eq(events.id, id)).limit(1);
  if (!event) notFound();
  let role: string;
  try {
    role = await assertMember(user.id, event.workspaceId, "view");
  } catch {
    notFound();
  }
  const canManage = can(role, "manage_events");
  const canStage = can(role, "run_stage");
  const canModerate = can(role, "moderate") || can(role, "helpdesk");

  const sessionRows = await db.select().from(sessions).where(eq(sessions.eventId, id)).orderBy(asc(sessions.startsAt));
  const roomRows = sessionRows.length
    ? await db.select().from(rooms).where(inArray(rooms.sessionId, sessionRows.map((s) => s.id))).orderBy(asc(rooms.name))
    : [];
  const regs = await db.select().from(registrations).where(eq(registrations.eventId, id)).orderBy(desc(registrations.createdAt));
  const finishing = (s: { broadcastStoppedAt: Date | null; egressId: string | null }) =>
    !s.egressId && Boolean(s.broadcastStoppedAt && Date.now() - s.broadcastStoppedAt.getTime() < 75_000);
  // While a session broadcasts (or just stopped), keep this page current without reloading.
  const watchLive = sessionRows.some((s) => s.egressId || finishing(s));
  const targetRows = sessionRows.length
    ? await db.select().from(streamTargets).where(inArray(streamTargets.sessionId, sessionRows.map((s) => s.id))).orderBy(asc(streamTargets.createdAt))
    : [];
  const [wsLimits] = await db.select({ maxStreamTargets: workspaces.maxStreamTargets }).from(workspaces).where(eq(workspaces.id, event.workspaceId)).limit(1);
  // Platform admins aren't limited in their own testing, like with events.
  const maxTargets = isAdminEmail(user.email) ? 6 : Math.min(6, wsLimits?.maxStreamTargets ?? 0);
  // While a session is broadcasting, show whether each platform is receiving it.
  const targetStatus: Record<string, string> = {};
  for (const s of sessionRows) {
    if (s.egressId && s.muxLiveStreamId && targetRows.some((t) => t.sessionId === s.id)) {
      Object.assign(targetStatus, await simulcastStatuses(s.muxLiveStreamId));
    }
  }

  // Each session gets a short speaker link (/s/<code>) the first time it's shown.
  for (const s of sessionRows) {
    if (!s.speakerCode) {
      const code = shortCode();
      await db.update(sessions).set({ speakerCode: code }).where(and(eq(sessions.id, s.id), isNull(sessions.speakerCode)));
      s.speakerCode = code;
    }
  }

  const publicUrl = `${appUrl()}/e/${event.slug}`;
  const attended = regs.filter((r) => r.attendedAt).length;
  const sources = Object.entries(
    regs.reduce<Record<string, number>>((acc, r) => {
      const k = r.utmSource || (r.referredBy ? `referral` : "direct");
      acc[k] = (acc[k] ?? 0) + 1;
      return acc;
    }, {}),
  ).sort((a, b) => b[1] - a[1]);

  return (
    <div className="space-y-8">
      {watchLive ? <AutoRefresh seconds={10} /> : sessionRows.some((s) => s.muxLiveStreamId) && <AutoRefresh seconds={20} />}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <Link href="/dashboard" className="text-sm text-slate-500">← Events</Link>
          <h1 className="mt-1 text-2xl font-bold">{event.title}</h1>
          <p className="text-sm text-slate-600">
            {fmtDateTime(event.startsAt, event.timezone)} – {fmtDateTime(event.endsAt, event.timezone)} ({event.timezone})
          </p>
          <p className="mt-1 text-sm">
            Public page:{" "}
            <a href={publicUrl} className="text-indigo-600" target="_blank">{publicUrl}</a>
          </p>
        </div>
        <div className="flex items-center gap-2">
          <span className="badge">{event.status}</span>
          {canManage && NEXT_STEPS[event.status].map(([s, label]) => (
            <form key={s} action={setEventStatus.bind(null, event.id, s)}>
              <button className={s === "live" ? "btn-primary" : "btn-secondary"}>{label}</button>
            </form>
          ))}
        </div>
      </div>

      {error && <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 sm:gap-4">
        <Stat label="Registered" value={regs.length} />
        <Stat label="Pending approval" value={regs.filter((r) => r.status === "pending").length} />
        <Stat label="Attended" value={attended} />
        <Stat label="Attendance rate" value={regs.length ? `${Math.round((attended / regs.length) * 100)}%` : "—"} />
      </div>

      {/* Agenda */}
      <section className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          <h2 className="text-lg font-semibold">Agenda</h2>
          {sessionRows.length === 0 && <p className="card text-sm text-slate-600">Add your first session.</p>}
          {sessionRows.map((s) => {
            const sRooms = roomRows.filter((r) => r.sessionId === s.id);
            const speakerUrl = `${appUrl()}/s/${s.speakerCode}`;
            return (
              <div key={s.id} className="card space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="badge capitalize">{s.type}</span>
                      <span className="text-xs text-slate-500">{s.track}</span>
                    </div>
                    <h3 className="mt-1 font-semibold">{s.title}</h3>
                    <p className="text-sm text-slate-600">
                      {fmtDateTime(s.startsAt, event.timezone)} · {TYPE_HELP[s.type]}
                    </p>
                    {s.speakers && <p className="text-sm text-slate-600">Speakers: {s.speakers}</p>}
                  </div>
                  {canManage && (
                    <form action={deleteSession.bind(null, event.id, s.id)}>
                      <button className="text-xs text-red-600">Delete</button>
                    </form>
                  )}
                </div>

                <div className="flex flex-wrap gap-2">
                  {canStage && (
                    <Link href={`/e/${event.slug}/live/${s.id}?host=1`} className="btn-primary" target="_blank">
                      Join as host
                    </Link>
                  )}
                  {canModerate && s.type !== "breakout" && (
                    <Link href={`/dashboard/events/${event.id}/qa?session=${s.id}`} className="btn-secondary" target="_blank">
                      Q&amp;A and polls
                    </Link>
                  )}
                  {canStage && <details className="text-sm">
                    <summary className="btn-secondary cursor-pointer">Speaker invite link</summary>
                    <div className="mt-2 flex gap-2">
                      <input readOnly value={speakerUrl} className="input py-1 font-mono text-xs" aria-label="Speaker invite link" />
                      <CopyButton text={speakerUrl} />
                    </div>
                    <p className="mt-1 text-xs text-slate-500">
                      Anyone with this link can speak on stage, so share it only with your speakers. Leaked?{" "}
                      <button form={`reset-${s.id}`} className="text-indigo-600 hover:underline">
                        Reset the link
                      </button>{" "}
                      and the old one stops working. <a href="/help/invite-speakers" target="_blank" className="text-indigo-600 hover:underline">Tips for speakers</a>
                    </p>
                    <form id={`reset-${s.id}`} action={resetSpeakerLink.bind(null, event.id, s.id)} />
                  </details>}
                </div>

                {s.type === "breakout" && (
                  <div>
                    <p className="text-sm font-medium">Rooms ({sRooms.length})</p>
                    <div className="mt-1 flex flex-wrap gap-2">
                      {sRooms.map((r) => <span key={r.id} className="badge">{r.name}</span>)}
                    </div>
                    {canManage && <form action={addBreakoutRoom.bind(null, event.id, s.id)} className="mt-2 flex gap-2">
                      <input name="name" placeholder="Room name, e.g. Climate data" className="input max-w-xs" />
                      <button className="btn-secondary">Add room</button>
                    </form>}
                  </div>
                )}

                {canManage && s.type !== "breakout" && (
                  <div className="rounded-lg bg-slate-50 p-3 text-sm">
                    {s.muxLiveStreamId ? (
                      <div className="space-y-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-medium">Broadcast mode on</span>
                          {s.egressId && s.broadcastTest ? (
                            <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-800">Test broadcast running</span>
                          ) : s.egressId ? (
                            <span className="rounded-full bg-red-500 px-2 py-0.5 text-xs font-semibold text-white">Broadcasting</span>
                          ) : (
                            <span className="badge">Not broadcasting</span>
                          )}
                        </div>
                        <p className="text-slate-600">
                          Attendees watch the stream (any audience size) and send questions; speakers present on the stage. The
                          host starts and stops the broadcast from the stage. Each broadcast is recorded.
                        </p>
                        <p className="text-slate-600">
                          <strong>Before the event:</strong> join as host and press <em>Test broadcast</em> to check the picture and sound.
                          Attendees can&apos;t see a test, and its recording is never used as the replay.
                        </p>
                        <div className="border-t border-slate-200 pt-2">
                          {(() => {
                            const ts = targetRows.filter((t) => t.sessionId === s.id);
                            return (
                              <>
                                <p className="font-medium">Also stream to YouTube, LinkedIn or Facebook</p>
                                <p className="text-xs text-slate-500">
                                  Guides:{" "}
                                  {[["stream-youtube", "YouTube"], ["stream-linkedin", "LinkedIn"], ["stream-facebook", "Facebook"], ["stream-other-platforms", "Others"], ["stream-not-reaching", "Troubleshooting"]].map(([slug, label], i) => (
                                    <span key={slug}>
                                      {i > 0 && " · "}
                                      <a href={`/help/${slug}`} target="_blank" className="text-indigo-600 hover:underline">{label}</a>
                                    </span>
                                  ))}
                                </p>
                                {maxTargets > 0 && (
                                  <p className="mt-1 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
                                    <strong>Plan ahead:</strong> platforms can only be added or removed while this session isn&apos;t broadcasting
                                    (a test broadcast counts too). Set them up before the event, then run a test broadcast to check them.
                                  </p>
                                )}
                                {ts.length > 0 && (
                                  <ul className="mt-1 space-y-1">
                                    {ts.map((t) => {
                                      const st = t.muxTargetId ? targetStatus[t.muxTargetId] : undefined;
                                      return (
                                        <li key={t.id} className="flex flex-wrap items-center gap-2">
                                          <span className="font-medium">{t.label || STREAM_PLATFORMS[t.platform].label}</span>
                                          <span className="font-mono text-xs text-slate-500">key {maskKey(t.streamKey)}</span>
                                          {finishing(s) ? null : s.egressId ? (
                                            st === "broadcasting" ? <span className="rounded-full bg-red-500 px-2 py-0.5 text-xs font-semibold text-white">Live</span>
                                            : st === "errored" ? <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs text-amber-800">Not reaching {STREAM_PLATFORMS[t.platform].label}: check the stream key (<a href="/help/stream-not-reaching" target="_blank" className="underline">help</a>)</span>
                                            : <span className="badge">Connecting…</span>
                                          ) : (
                                            <form action={removeStreamTarget.bind(null, event.id, s.id, t.id)}>
                                              <button className="text-xs text-red-600">Remove</button>
                                            </form>
                                          )}
                                        </li>
                                      );
                                    })}
                                  </ul>
                                )}
                                {maxTargets === 0 ? (
                                  <p className="mt-1 text-xs text-slate-500">
                                    Not included in your plan. <Link href="/pricing" className="text-indigo-600">Upgrade or get a quote</Link>.
                                  </p>
                                ) : s.egressId ? (
                                  <p className="mt-1 text-xs text-slate-500">Locked while broadcasting: platforms can be added or removed after the broadcast stops.</p>
                                ) : finishing(s) ? (
                                  <p className="mt-1 text-xs text-amber-700">
                                    Finishing up… you can add or remove platforms about a minute after the broadcast stops. This page updates by itself.
                                  </p>
                                ) : ts.length < maxTargets ? (
                                  <>
                                    <p className="mt-1 text-xs text-slate-500">
                                      Set up a live stream on the platform and paste its key here. When you press Start broadcast on the stage, it goes
                                      there too (on YouTube and LinkedIn you may also need to press Go live there). Your plan includes {maxTargets} {maxTargets === 1 ? "platform" : "platforms"} per session.
                                    </p>
                                    <StreamTargetForm action={addStreamTarget.bind(null, event.id, s.id)} />
                                  </>
                                ) : (
                                  <p className="mt-1 text-xs text-slate-500">You&apos;ve used all {maxTargets} {maxTargets === 1 ? "platform" : "platforms"} in your plan for this session.</p>
                                )}
                              </>
                            );
                          })()}
                        </div>
                        <details>
                          <summary className="cursor-pointer text-xs text-indigo-600">Stream from OBS or an encoder instead</summary>
                          <p className="mt-1 font-mono text-xs">Server: {MUX_RTMP_URL}</p>
                          <p className="font-mono text-xs">Stream key: {s.muxStreamKey}</p>
                        </details>
                        <div className="border-t border-slate-200 pt-2">
                          {s.replayPlaybackId ? (
                            <div className="flex flex-wrap items-center gap-3">
                              <span>
                                Replay published until{" "}
                                {s.replayUntil?.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}
                              </span>
                              <form action={publishReplay.bind(null, event.id, s.id)}><button className="text-xs text-indigo-600">Use latest recording</button></form>
                              <form action={removeReplay.bind(null, event.id, s.id)}><button className="text-xs text-red-600">Remove replay and delete recording</button></form>
                            </div>
                          ) : (
                            <form action={publishReplay.bind(null, event.id, s.id)} className="flex flex-wrap items-center gap-3">
                              <span className="text-slate-600">After the broadcast, publish the recording as a replay for registered attendees.</span>
                              <button className="btn-secondary py-1">Publish replay</button>
                            </form>
                          )}
                        </div>
                        {!s.egressId && !s.replayPlaybackId && (
                          <form action={disableBroadcast.bind(null, event.id, s.id)}>
                            <button className="text-xs text-slate-500 hover:text-slate-800">Turn broadcast mode off</button>
                          </form>
                        )}
                      </div>
                    ) : (
                      <form action={enableBroadcast.bind(null, event.id, s.id)} className="flex flex-wrap items-center justify-between gap-3">
                        <span className="text-slate-600">
                          <strong>Broadcast mode</strong>: for audiences over 1,000, or to record and offer a replay. Attendees watch
                          a stream instead of joining the stage.
                        </span>
                        <button className="btn-secondary py-1">Turn on broadcast mode</button>
                      </form>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {canManage && <div>
          <h2 className="text-lg font-semibold">Add session</h2>
          <form action={addSession.bind(null, event.id)} className="card mt-3 space-y-3">
            <div><label className="label">Title</label><input name="title" className="input" required /></div>
            <SessionFormatFields />
            <div><label className="label">Track</label><input name="track" defaultValue="Main stage" className="input" /></div>
            <div><label className="label">Starts</label><input name="startsAt" type="datetime-local" defaultValue={toLocalInput(event.startsAt, event.timezone)} className="input" required /></div>
            <div><label className="label">Ends</label><input name="endsAt" type="datetime-local" defaultValue={toLocalInput(event.endsAt, event.timezone)} className="input" required /></div>
            <div><label className="label">Speakers</label><input name="speakers" placeholder="Comma-separated names" className="input" /></div>
            <button className="btn-primary w-full">Add session</button>
            <p className="text-xs text-slate-500">Times in {event.timezone}.</p>
          </form>
        </div>}
      </section>

      {/* Audience */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold">Registrations</h2>
          <a href={`/dashboard/events/${event.id}/export`} className="btn-secondary">Export CSV</a>
        </div>
        {sources.length > 0 && (
          <p className="text-sm text-slate-600">
            Sources: {sources.map(([k, v]) => `${k} (${v})`).join(" · ")}
          </p>
        )}
        <div className="card overflow-x-auto p-0">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
              <tr>
                <th className="p-3">Name</th><th className="p-3">Email</th><th className="p-3">Organization</th>
                <th className="p-3">Source</th><th className="p-3">Status</th><th className="p-3">Attended</th><th className="p-3" />
              </tr>
            </thead>
            <tbody>
              {regs.length === 0 && (
                <tr><td colSpan={7} className="p-3 text-slate-500">No registrations yet. Publish the event and share the public page.</td></tr>
              )}
              {regs.map((r) => (
                <tr key={r.id} className="border-b border-slate-100">
                  <td className="p-3">{r.name}</td>
                  <td className="p-3">{r.email}</td>
                  <td className="p-3">{r.organization}</td>
                  <td className="p-3">{r.utmSource ?? (r.referredBy ? "referral" : "direct")}</td>
                  <td className="p-3"><span className="badge">{r.status}</span></td>
                  <td className="p-3">{r.attendedAt ? "Yes" : "—"}</td>
                  <td className="p-3">
                    {canManage && r.status === "pending" && (
                      <div className="flex gap-2">
                        <form action={setRegistrationStatus.bind(null, event.id, r.id, "approved")}><button className="text-indigo-600">Approve</button></form>
                        <form action={setRegistrationStatus.bind(null, event.id, r.id, "rejected")}><button className="text-red-600">Reject</button></form>
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="card">
      <p className="text-sm text-slate-500">{label}</p>
      <p className="mt-1 text-2xl font-bold">{value}</p>
    </div>
  );
}
