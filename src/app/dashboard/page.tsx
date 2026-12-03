import Link from "next/link";
import { count, desc, eq } from "drizzle-orm";
import { db, events, registrations } from "@/db";
import { requireUser } from "@/lib/auth";
import { fmtDateTime, TIMEZONES } from "@/lib/util";
import { createEvent } from "../actions";

export default async function Dashboard({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  const { workspace } = await requireUser();

  const rows = await db
    .select({ event: events, regs: count(registrations.id) })
    .from(events)
    .leftJoin(registrations, eq(registrations.eventId, events.id))
    .where(eq(events.workspaceId, workspace.id))
    .groupBy(events.id)
    .orderBy(desc(events.startsAt));

  return (
    <div className="grid gap-8 lg:grid-cols-3">
      <section className="lg:col-span-2">
        <h1 className="text-2xl font-bold">Events</h1>
        <p className="text-sm text-slate-600">
          {rows.length} of {workspace.maxEvents} events used on your plan
        </p>
        {error && <p className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
        <div className="mt-6 space-y-3">
          {rows.length === 0 && <p className="card text-sm text-slate-600">No events yet. Create your first one.</p>}
          {rows.map(({ event, regs }) => (
            <Link key={event.id} href={`/dashboard/events/${event.id}`} className="card block hover:border-indigo-300">
              <div className="flex items-center justify-between">
                <h2 className="font-semibold">{event.title}</h2>
                <span className="badge">{event.status}</span>
              </div>
              <p className="mt-1 text-sm text-slate-600">
                {fmtDateTime(event.startsAt, event.timezone)} · {regs} registered
              </p>
            </Link>
          ))}
        </div>
      </section>

      <section>
        <h2 className="text-lg font-semibold">New event</h2>
        <form action={createEvent} className="card mt-3 space-y-3">
          <div><label className="label">Title</label><input name="title" className="input" required /></div>
          <div><label className="label">Description</label><textarea name="description" rows={3} className="input" /></div>
          <div><label className="label">Starts</label><input name="startsAt" type="datetime-local" className="input" required /></div>
          <div><label className="label">Ends</label><input name="endsAt" type="datetime-local" className="input" required /></div>
          <div>
            <label className="label">Time zone</label>
            <select name="timezone" className="input" defaultValue="Asia/Kolkata">
              {TIMEZONES.map((t) => <option key={t}>{t}</option>)}
            </select>
          </div>
          <div><label className="label">Capacity (optional)</label><input name="capacity" type="number" min={1} className="input" /></div>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="requiresApproval" /> Approve registrations manually</label>
          <button className="btn-primary w-full">Create event</button>
        </form>
        <p className="mt-2 text-xs text-slate-500">Start and end times are read in the time zone you pick.</p>
      </section>
    </div>
  );
}
