import Link from "next/link";
import { notFound } from "next/navigation";
import { asc, eq } from "drizzle-orm";
import { db, events, sessions } from "@/db";
import { assertMember, requireUser } from "@/lib/auth";
import { can } from "@/lib/permissions";
import ModerationConsole from "@/components/ModerationConsole";
import PollsManager from "@/components/PollsManager";

/** Q&A moderation and help desk for an event's stage sessions. */
export default async function QAPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ session?: string; view?: string }>;
}) {
  const { id } = await params;
  const { session: wanted, view } = await searchParams;
  const { user } = await requireUser();
  const [event] = await db.select().from(events).where(eq(events.id, id)).limit(1);
  if (!event) notFound();
  let role: string;
  try {
    role = await assertMember(user.id, event.workspaceId, "view");
  } catch {
    notFound();
  }
  if (!can(role, "moderate") && !can(role, "helpdesk")) notFound();

  const list = (await db.select().from(sessions).where(eq(sessions.eventId, id)).orderBy(asc(sessions.startsAt))).filter(
    (s) => s.type !== "breakout",
  );
  const current = list.find((s) => s.id === wanted) ?? list[0];
  const showPolls = view === "polls" && can(role, "moderate");

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <Link href={`/dashboard/events/${id}`} className="text-sm text-slate-500">← {event.title}</Link>
          <h1 className="mt-1 text-2xl font-bold">Q&amp;A, polls and help desk</h1>
        </div>
        <a href={`/dashboard/events/${id}/questions-export`} className="btn-secondary">Export questions (CSV)</a>
      </div>
      {list.length === 0 ? (
        <p className="card text-sm text-slate-600">This event has no webinar, panel or keynote sessions yet.</p>
      ) : (
        <>
          <div className="flex flex-wrap gap-2">
            {list.map((s) => (
              <Link
                key={s.id}
                href={`?session=${s.id}${showPolls ? "&view=polls" : ""}`}
                className={`rounded-full px-3 py-1 text-sm ${s.id === current.id ? "bg-indigo-600 text-white" : "bg-white text-slate-700 ring-1 ring-slate-200"}`}
              >
                {s.title}
              </Link>
            ))}
          </div>
          {can(role, "moderate") && (
            <div className="flex gap-2 border-b border-slate-200">
              <Link href={`?session=${current.id}`} className={`-mb-px border-b-2 px-3 py-2 text-sm font-medium ${showPolls ? "border-transparent text-slate-500" : "border-indigo-600 text-indigo-700"}`}>Q&amp;A and help desk</Link>
              <Link href={`?session=${current.id}&view=polls`} className={`-mb-px border-b-2 px-3 py-2 text-sm font-medium ${showPolls ? "border-indigo-600 text-indigo-700" : "border-transparent text-slate-500"}`}>Polls</Link>
            </div>
          )}
          {showPolls ? <PollsManager key={current.id} sessionId={current.id} /> : <ModerationConsole key={current.id} sessionId={current.id} />}
        </>
      )}
    </div>
  );
}
