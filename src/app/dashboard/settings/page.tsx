import { requireUser } from "@/lib/auth";
import { updateWorkspaceSettings } from "@/app/actions";

export default async function Settings({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; saved?: string }>;
}) {
  const { error, saved } = await searchParams;
  const { workspace, role } = await requireUser();
  const isOwner = role === "owner";

  return (
    <div className="max-w-2xl">
      <h1 className="text-2xl font-bold">Workspace settings</h1>
      {error && <p className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
      {saved && <p className="mt-4 rounded-lg bg-green-50 p-3 text-sm text-green-700">Saved.</p>}

      <form action={updateWorkspaceSettings} className="card mt-6 space-y-5">
        <div>
          <label className="label">Organization name</label>
          <input name="name" defaultValue={workspace.name} className="input" required disabled={!isOwner} />
          <p className="mt-1 text-xs text-slate-500">
            Shown on event pages, and as the sender of attendee emails: &ldquo;{workspace.name} via EventsNxt&rdquo;.
          </p>
        </div>

        <div>
          <label className="label">Contact email for attendees</label>
          <input
            name="contactEmail"
            type="email"
            defaultValue={workspace.contactEmail ?? ""}
            placeholder="events@yourorganization.com"
            className="input"
            required
            disabled={!isOwner}
          />
          <p className="mt-1 text-xs text-slate-500">
            When attendees reply to a confirmation or join-link email, their reply goes here. It&apos;s also shown on
            your event pages.
          </p>
        </div>

        <div>
          <label className="label">Brand color</label>
          <div className="flex items-center gap-3">
            <input name="brandColor" type="color" defaultValue={workspace.brandColor} className="h-10 w-16 rounded border border-slate-300" disabled={!isOwner} />
            <span className="text-xs text-slate-500">Used for the banner on your event pages.</span>
          </div>
        </div>

        {isOwner ? (
          <button className="btn-primary">Save settings</button>
        ) : (
          <p className="text-sm text-slate-500">Only the workspace owner can change these settings.</p>
        )}
      </form>
    </div>
  );
}
