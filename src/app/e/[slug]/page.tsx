import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { getPublicEvent } from "@/lib/public";
import { fmtDateTime } from "@/lib/util";
import { register } from "@/app/actions";
import SubmitButton from "@/components/SubmitButton";
import JsonLd from "@/components/JsonLd";
import { SITE_URL } from "@/lib/site";

/** Description for search results and shares, even when the organiser left it empty. */
function summaryOf(e: { title: string; description: string; startsAt: Date; timezone: string }, org: string) {
  const d = e.description.replace(/\s+/g, " ").trim();
  if (d) return d.length > 160 ? `${d.slice(0, 157)}…` : d;
  return `${e.title}: an online event by ${org} on ${fmtDateTime(e.startsAt, e.timezone)}. Register free on EventsNxt.`;
}

type Props = {
  params: Promise<{ slug: string }>;
  searchParams: Promise<Record<string, string | undefined>>;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const data = await getPublicEvent((await params).slug);
  if (!data) return { robots: { index: false } };
  const { event, workspace } = data;
  const description = summaryOf(event, workspace.name);
  const url = `/e/${event.slug}`;
  return {
    title: `${event.title} · ${workspace.name}`,
    description,
    alternates: { canonical: url },
    openGraph: { type: "website", url, title: event.title, description },
    twitter: { card: "summary_large_image", title: event.title, description },
  };
}

export default async function PublicEvent({ params, searchParams }: Props) {
  const { slug } = await params;
  const sp = await searchParams;
  const data = await getPublicEvent(slug);
  if (!data) notFound();
  const { event, workspace, agenda } = data;
  const open = event.status === "published" || event.status === "live";

  const url = `${SITE_URL}/e/${event.slug}`;
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Event",
    name: event.title,
    description: summaryOf(event, workspace.name),
    startDate: event.startsAt.toISOString(),
    endDate: event.endsAt.toISOString(),
    eventAttendanceMode: "https://schema.org/OnlineEventAttendanceMode",
    eventStatus: "https://schema.org/EventScheduled",
    location: { "@type": "VirtualLocation", url },
    image: [`${url}/opengraph-image`],
    organizer: { "@type": "Organization", name: workspace.name, url },
    offers: {
      "@type": "Offer",
      url,
      price: "0",
      priceCurrency: "INR",
      availability: open ? "https://schema.org/InStock" : "https://schema.org/SoldOut",
      validFrom: event.createdAt.toISOString(),
    },
    ...(agenda.length > 0 && {
      subEvent: agenda.map((s) => ({
        "@type": "Event",
        name: s.title,
        startDate: s.startsAt.toISOString(),
        endDate: s.endsAt.toISOString(),
        eventAttendanceMode: "https://schema.org/OnlineEventAttendanceMode",
        location: { "@type": "VirtualLocation", url },
      })),
    }),
  };

  return (
    <main>
      <JsonLd data={jsonLd} />
      <section className="text-white" style={{ background: workspace.brandColor }}>
        <div className="mx-auto max-w-5xl px-6 py-16">
          <p className="text-sm opacity-80">{workspace.name} presents</p>
          <h1 className="mt-2 text-4xl font-bold">{event.title}</h1>
          <p className="mt-3 opacity-90">
            {fmtDateTime(event.startsAt, event.timezone)} ({event.timezone}) · Online
          </p>
          <div className="mt-6 flex flex-wrap items-center gap-3">
            {open && (
              <a href="#register" className="inline-flex items-center rounded-lg bg-white px-5 py-2.5 text-sm font-semibold text-slate-900 shadow hover:bg-slate-100">
                {event.requiresApproval ? "Request a place" : "Register free"}
              </a>
            )}
            {event.status === "live" && <span className="rounded-full bg-red-500 px-3 py-1 text-sm font-semibold">Live now</span>}
          </div>
        </div>
      </section>

      <div className="mx-auto grid max-w-5xl gap-8 px-6 py-10 lg:grid-cols-3">
        <div className="space-y-8 lg:col-span-2">
          {event.description && <p className="whitespace-pre-line text-slate-700">{event.description}</p>}
          <div>
            <h2 className="text-xl font-semibold">Agenda</h2>
            <div className="mt-4 space-y-3">
              {agenda.length === 0 && <p className="text-sm text-slate-500">Agenda coming soon.</p>}
              {agenda.map((s) => (
                <div key={s.id} className="card">
                  <div className="flex items-center gap-2 text-xs text-slate-500">
                    <span>{fmtDateTime(s.startsAt, event.timezone)}</span>·<span className="capitalize">{s.type}</span>·<span>{s.track}</span>
                  </div>
                  <h3 className="mt-1 font-semibold">{s.title}</h3>
                  {s.speakers && <p className="text-sm text-slate-600">{s.speakers}</p>}
                </div>
              ))}
            </div>
          </div>
        </div>

        <aside>
          <div id="register" className="card sticky top-6 scroll-mt-6">
            <h2 className="text-lg font-semibold">Register</h2>
            {sp.error && <p className="mt-3 rounded-lg bg-red-50 p-3 text-sm text-red-700">{sp.error}</p>}
            {open ? (
              <form action={register.bind(null, slug)} className="mt-4 space-y-3">
                <div><label className="label">Full name</label><input name="name" className="input" required /></div>
                <div><label className="label">Email</label><input name="email" type="email" className="input" required /></div>
                <div><label className="label">Organization</label><input name="organization" className="input" /></div>
                <div><label className="label">Job title</label><input name="jobTitle" className="input" /></div>
                {/* Audience-acquisition attribution, carried from the link that brought them here */}
                <input type="hidden" name="utmSource" value={sp.utm_source ?? ""} />
                <input type="hidden" name="utmMedium" value={sp.utm_medium ?? ""} />
                <input type="hidden" name="utmCampaign" value={sp.utm_campaign ?? ""} />
                <input type="hidden" name="ref" value={sp.ref ?? ""} />
                <SubmitButton pendingText="Registering…">
                  {event.requiresApproval ? "Request a place" : "Register free"}
                </SubmitButton>
                <p className="text-xs text-slate-500">We&apos;ll email you a personal join link.</p>
              </form>
            ) : (
              <p className="mt-3 text-sm text-slate-600">Registration is closed.</p>
            )}
            {workspace.contactEmail && (
              <p className="mt-4 border-t border-slate-100 pt-3 text-xs text-slate-500">
                Questions about this event?{" "}
                <a href={`mailto:${workspace.contactEmail}`} className="text-indigo-600">Contact {workspace.name}</a>
              </p>
            )}
          </div>
        </aside>
      </div>
    </main>
  );
}
