import Link from "next/link";
import type { Metadata } from "next";
import PlanCard from "@/components/PlanCard";
import QuoteForm from "@/components/QuoteForm";
import { BUYABLE_PLANS } from "@/lib/plans";

export const metadata: Metadata = {
  title: "Pricing",
  description: "Plans for webinars, panels, keynotes and breakout rooms, or an instant quote for your events. Prices in INR; annual billing charges 10 months for 12.",
  alternates: { canonical: "/pricing" },
  openGraph: { url: "/pricing", title: "EventsNxt pricing" },
};

export default function PricingPage() {
  return (
    <main>
      <header className="mx-auto flex max-w-6xl items-center justify-between px-6 py-5">
        <Link href="/" className="text-lg font-bold">EventsNxt</Link>
        <nav className="flex items-center gap-3">
          <Link href="/help" className="text-sm text-slate-600 hover:text-slate-900">Help</Link>
          <Link href="/login" className="btn-secondary">Log in</Link>
          <Link href="/signup" className="btn-primary">Start free</Link>
        </nav>
      </header>

      <section className="mx-auto max-w-6xl px-6 pb-12 pt-8 text-center">
        <h1 className="text-4xl font-bold tracking-tight">Simple plans, or a price made for you</h1>
        <p className="mx-auto mt-4 max-w-2xl text-slate-600">
          Every plan includes event pages, registration, webinars, panels, keynotes and breakout rooms. Start with a free
          trial: 1 event, up to 50 attendees.
        </p>
      </section>

      <section className="mx-auto grid max-w-6xl gap-5 px-6 sm:grid-cols-2 lg:grid-cols-5">
        {[...BUYABLE_PLANS, "enterprise" as const].map((k) => (
          <PlanCard
            key={k}
            plan={k}
            highlight={k === "growth"}
            action={
              k === "enterprise" ? (
                <a href="#quote" className="btn-secondary w-full">Get a quote</a>
              ) : (
                <Link href="/signup" className={k === "growth" ? "btn-primary w-full" : "btn-secondary w-full"}>Start free</Link>
              )
            }
          />
        ))}
      </section>
      <p className="mt-4 text-center text-sm text-slate-500">Prices exclude 18% GST. Annual billing: 2 months free.</p>

      <section id="quote" className="mx-auto max-w-3xl scroll-mt-6 px-6 py-16">
        <h2 className="text-center text-2xl font-bold">Get an instant quote</h2>
        <p className="mb-6 mt-2 text-center text-slate-600">
          Tell us about your events and see your price right away.
        </p>
        <QuoteForm />
      </section>
    </main>
  );
}
