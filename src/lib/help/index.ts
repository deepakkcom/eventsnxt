import { PLANS, type PlanKey } from "@/lib/plans";
import { ROLE_HELP, ROLE_LABELS } from "@/lib/permissions";
import { ARTICLES, CATEGORIES, type HelpArticle } from "./articles";

export { ARTICLES, CATEGORIES };
export type { HelpArticle };

export const SUPPORT_EMAIL = process.env.SUPPORT_EMAIL || "events@eventsnxt.com";

const PLAN_ORDER: PlanKey[] = ["free", "starter", "growth", "pro", "one_time", "enterprise"];

/** e.g. "Growth (1), Pro (3)". Plans where the value is 0/false are left out. */
function plansWith(field: "streamTargets" | "replayMonths" | "teamSeats" | "qaModeration") {
  const parts = PLAN_ORDER.flatMap((k) => {
    const p = PLANS[k] as unknown as Record<string, unknown> & { label: string };
    const v = p[field];
    if (!v) return [];
    if (field === "qaModeration") return [p.label];
    if (field === "replayMonths") return [`${p.label}: ${v} ${v === 1 ? "month" : "months"}`];
    return [`${p.label}: ${v}`];
  });
  if (field === "qaModeration") return `the ${parts.join(", ")} plans`;
  return parts.join("; ");
}

/** Fills plan-dependent details, so articles never drift from the real plans. */
function fill(body: string) {
  return body
    .replace("{plans:streamTargets}", plansWith("streamTargets"))
    .replace("{plans:replayMonths}", plansWith("replayMonths"))
    .replace("{plans:teamSeats}", plansWith("teamSeats"))
    .replace("{plans:qaModeration}", plansWith("qaModeration"))
    .replace("{supportEmail}", SUPPORT_EMAIL)
    .replace(
      "{roles}",
      (Object.keys(ROLE_HELP) as (keyof typeof ROLE_HELP)[]).map((r) => `- **${ROLE_LABELS[r]}:** ${ROLE_HELP[r]}.`).join("\n") +
        "\n- **Owner:** everything, including billing and the team.",
    );
}

export function getArticle(slug: string) {
  const a = ARTICLES.find((x) => x.slug === slug);
  return a ? { ...a, body: fill(a.body) } : null;
}

/** Plain text of an article, for searching. */
function plain(md: string) {
  return md.replace(/\[([^\]]+)\]\([^)]+\)/g, "$1").replace(/[*`>#]/g, " ").replace(/\s+/g, " ").trim();
}

/** Compact index sent to the browser for instant search. */
export function searchIndex() {
  return ARTICLES.map((a) => ({
    slug: a.slug,
    category: a.category,
    title: a.title,
    summary: a.summary,
    keywords: a.keywords ?? "",
    text: plain(fill(a.body)),
  }));
}
export type SearchEntry = ReturnType<typeof searchIndex>[number];
