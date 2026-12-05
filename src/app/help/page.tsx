import Link from "next/link";
import type { Metadata } from "next";
import { Suspense } from "react";
import { ARTICLES, CATEGORIES, searchIndex } from "@/lib/help";
import HelpSearch from "@/components/help/HelpSearch";

export const metadata: Metadata = {
  title: "Help centre",
  alternates: { canonical: "/help" },
  description: "How to run online events with EventsNxt: setup, broadcasting, streaming to YouTube and LinkedIn, Q&A, polls and more.",
};

export default function HelpHome() {
  const categoryNames = Object.fromEntries(CATEGORIES.map((c) => [c.id, c.title]));
  return (
    <div>
      <h1 className="text-3xl font-bold tracking-tight">How can we help?</h1>
      <p className="mt-2 text-slate-600">Guides for organisers, speakers and attendees.</p>
      <div className="mt-6">
        <Suspense>
          <HelpSearch index={searchIndex()} categories={categoryNames} />
        </Suspense>
      </div>

      <div className="mt-10 grid gap-5 sm:grid-cols-2">
        {CATEGORIES.map((c) => (
          <section key={c.id} id={c.id} className="card">
            <h2 className="font-semibold">{c.title}</h2>
            <p className="text-sm text-slate-500">{c.blurb}</p>
            <ul className="mt-3 space-y-1.5">
              {ARTICLES.filter((a) => a.category === c.id).map((a) => (
                <li key={a.slug}>
                  <Link href={`/help/${a.slug}`} className="text-sm text-indigo-700 hover:underline">
                    {a.title}
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>

      <p className="mt-10 text-center text-sm text-slate-500">
        Can&apos;t find what you need?{" "}
        <Link href="/help/contact-support" className="text-indigo-600 hover:underline">Contact support</Link>
      </p>
    </div>
  );
}
