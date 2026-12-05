import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { ARTICLES, CATEGORIES, getArticle } from "@/lib/help";
import HelpMarkdown from "@/components/help/HelpMarkdown";
import JsonLd from "@/components/JsonLd";
import { SITE_URL } from "@/lib/site";

export function generateStaticParams() {
  return ARTICLES.map((a) => ({ slug: a.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const a = getArticle((await params).slug);
  return a
    ? {
        title: `${a.title} · Help`,
        description: a.summary,
        alternates: { canonical: `/help/${a.slug}` },
        openGraph: { type: "article", url: `/help/${a.slug}`, title: a.title, description: a.summary },
      }
    : {};
}

export default async function HelpArticlePage({ params }: { params: Promise<{ slug: string }> }) {
  const a = getArticle((await params).slug);
  if (!a) notFound();
  const category = CATEGORIES.find((c) => c.id === a.category)!;
  const related = ARTICLES.filter((x) => x.category === a.category && x.slug !== a.slug);

  const jsonLd = [
    {
      "@context": "https://schema.org",
      "@type": "TechArticle",
      headline: a.title,
      description: a.summary,
      url: `${SITE_URL}/help/${a.slug}`,
      publisher: { "@type": "Organization", name: "EventsNxt", url: SITE_URL },
    },
    {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: "Help centre", item: `${SITE_URL}/help` },
        { "@type": "ListItem", position: 2, name: category.title, item: `${SITE_URL}/help#${category.id}` },
        { "@type": "ListItem", position: 3, name: a.title, item: `${SITE_URL}/help/${a.slug}` },
      ],
    },
  ];

  return (
    <div className="grid gap-10 lg:grid-cols-[1fr_16rem]">
      <JsonLd data={jsonLd} />
      <article className="min-w-0">
        <nav className="text-sm text-slate-500">
          <Link href="/help" className="hover:text-slate-800">Help centre</Link> ›{" "}
          <Link href={`/help#${category.id}`} className="hover:text-slate-800">{category.title}</Link>
        </nav>
        <h1 className="mt-2 text-3xl font-bold tracking-tight">{a.title}</h1>
        <p className="mt-2 text-lg text-slate-600">{a.summary}</p>
        <div className="mt-6 rounded-lg border border-slate-200 bg-white p-6">
          <HelpMarkdown source={a.body} />
        </div>
        <p className="mt-6 text-sm text-slate-500">
          Didn&apos;t solve it? <Link href="/help/contact-support" className="text-indigo-600 hover:underline">Contact support</Link> or{" "}
          <Link href="/help" className="text-indigo-600 hover:underline">search the help centre</Link>.
        </p>
      </article>
      {related.length > 0 && (
        <aside>
          <h2 className="text-sm font-semibold text-slate-900">More in {category.title}</h2>
          <ul className="mt-3 space-y-2">
            {related.map((r) => (
              <li key={r.slug}>
                <Link href={`/help/${r.slug}`} className="text-sm text-indigo-700 hover:underline">{r.title}</Link>
              </li>
            ))}
          </ul>
        </aside>
      )}
    </div>
  );
}
