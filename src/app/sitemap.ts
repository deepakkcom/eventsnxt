import type { MetadataRoute } from "next";
import { inArray } from "drizzle-orm";
import { db, events } from "@/db";
import { ARTICLES } from "@/lib/help";
import { SITE_URL } from "@/lib/site";

// Built on request (cheap), so new events appear at once and builds never need the database.
export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const now = new Date();
  const pages: MetadataRoute.Sitemap = [
    { url: `${SITE_URL}/`, lastModified: now, changeFrequency: "weekly", priority: 1 },
    { url: `${SITE_URL}/pricing`, lastModified: now, changeFrequency: "monthly", priority: 0.8 },
    { url: `${SITE_URL}/help`, lastModified: now, changeFrequency: "weekly", priority: 0.7 },
    { url: `${SITE_URL}/signup`, changeFrequency: "yearly", priority: 0.5 },
    ...ARTICLES.map((a) => ({ url: `${SITE_URL}/help/${a.slug}`, changeFrequency: "monthly" as const, priority: 0.6 })),
  ];
  let eventPages: MetadataRoute.Sitemap = [];
  try {
    const rows = await db
      .select({ slug: events.slug, createdAt: events.createdAt, endsAt: events.endsAt })
      .from(events)
      .where(inArray(events.status, ["published", "live"]));
    eventPages = rows.map((e) => ({ url: `${SITE_URL}/e/${e.slug}`, lastModified: e.createdAt, changeFrequency: "daily" as const, priority: 0.7 }));
  } catch (err) {
    console.warn("[sitemap] events unavailable", err);
  }
  return [...pages, ...eventPages];
}
