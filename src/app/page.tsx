import Link from "next/link";
import { PLANS } from "@/lib/plans";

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
      <header className="mx-auto flex max-w-6xl items-center justify-between px-6 py-5">
        <span className="text-lg font-bold">EventSphere</span>
        <nav className="flex gap-3">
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
        <h2 className="mb-6 text-center text-2xl font-bold">Plans</h2>
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {(["one_time", "starter", "pro", "enterprise"] as const).map((k) => {
            const p = PLANS[k];
            return (
              <div key={k} className="card">
                <h3 className="font-semibold">{p.label}</h3>
                <p className="mt-2 text-2xl font-bold">
                  {p.priceInr ? `₹${p.priceInr.toLocaleString("en-IN")}` : "Talk to us"}
                  {p.interval && <span className="text-sm font-normal text-slate-500"> / {p.interval}</span>}
                </p>
                <ul className="mt-4 space-y-1 text-sm text-slate-600">
                  <li>{p.maxEvents.toLocaleString("en-IN")} events</li>
                  <li>Up to {p.maxAttendeesPerEvent.toLocaleString("en-IN")} attendees each</li>
                </ul>
              </div>
            );
          })}
        </div>
      </section>
    </main>
  );
}
