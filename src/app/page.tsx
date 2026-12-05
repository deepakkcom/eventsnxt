import Link from "next/link";
import PlanCard from "@/components/PlanCard";
import type { Metadata } from "next";
import JsonLd from "@/components/JsonLd";
import { SITE_DESCRIPTION, SITE_NAME, SITE_URL } from "@/lib/site";

export const metadata: Metadata = { alternates: { canonical: "/" } };

const siteJsonLd = [
  {
    "@context": "https://schema.org",
    "@type": "Organization",
    name: SITE_NAME,
    url: SITE_URL,
    logo: `${SITE_URL}/icon.svg`,
  },
  {
    "@context": "https://schema.org",
    "@type": "SoftwareApplication",
    name: SITE_NAME,
    url: SITE_URL,
    applicationCategory: "BusinessApplication",
    operatingSystem: "Web browser",
    description: SITE_DESCRIPTION,
    offers: { "@type": "Offer", price: "0", priceCurrency: "INR", description: "Free trial" },
  },
];

const features = [
  ["Registration & audience growth", "Branded event pages, approvals, capacity limits, UTM and referral tracking, automatic join emails."],
  ["Webinars & talks", "Presenter stage with screen share and chat for audiences of any size."],
  ["Panel discussions", "Multiple speakers and a moderator on one stage, audience watching live."],
  ["Keynotes", "Broadcast to thousands over HLS, with the recording saved for replay."],
  ["Breakout rooms", "Parallel small-group rooms that attendees can pick from."],
  ["Built for teams", "Each customer gets a workspace with plan limits and team roles."],
];

export default function Home() {
  return (
    <main>
      <JsonLd data={siteJsonLd} />
      <header className="mx-auto flex max-w-6xl items-center justify-between px-6 py-5">
        <span className="text-lg font-bold">EventsNxt</span>
        <nav className="flex items-center gap-3">
          <Link href="/pricing" className="text-sm text-slate-600 hover:text-slate-900">Pricing</Link>
          <Link href="/help" className="text-sm text-slate-600 hover:text-slate-900">Help</Link>
          <Link href="/login" className="btn-secondary">Log in</Link>
          <Link href="/signup" className="btn-primary">Start free</Link>
        </nav>
      </header>

      <section className="mx-auto max-w-4xl px-6 py-20 text-center">
        <h1 className="text-4xl font-bold tracking-tight sm:text-5xl">Run online events end to end</h1>
        <p className="mx-auto mt-5 max-w-2xl text-lg text-slate-600">
          For enterprises, research institutes and media firms: registration, webinars, panels, keynotes and breakout
          rooms in one platform.
        </p>
        <Link href="/signup" className="btn-primary mt-8 px-6 py-3 text-base">Create your workspace</Link>
      </section>

      <section className="mx-auto grid max-w-6xl gap-5 px-6 pb-20 sm:grid-cols-2 lg:grid-cols-3">
        {features.map(([t, d]) => (
          <div key={t} className="card">
            <h3 className="font-semibold">{t}</h3>
            <p className="mt-2 text-sm text-slate-600">{d}</p>
          </div>
        ))}
      </section>

      <section className="mx-auto max-w-6xl px-6 pb-24">
        <h2 className="mb-2 text-center text-2xl font-bold">Plans</h2>
        <p className="mb-8 text-center text-slate-600">
          Start free. Pick a plan, or <Link href="/pricing#quote" className="text-indigo-600">get an instant quote</Link> for your events.
        </p>
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {(["starter", "growth", "pro", "one_time"] as const).map((k) => (
            <PlanCard key={k} plan={k} highlight={k === "growth"} />
          ))}
        </div>
        <p className="mt-6 text-center">
          <Link href="/pricing" className="btn-secondary">See all plans and get a quote</Link>
        </p>
      </section>
    </main>
  );
}
