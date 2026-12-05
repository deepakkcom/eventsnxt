/** Public address used in canonical links, the sitemap and share previews. */
export const SITE_URL = (process.env.SITE_URL || process.env.APP_URL || "https://eventsnxt.com").replace(/\/$/, "");
export const SITE_NAME = "EventsNxt";
export const SITE_DESCRIPTION =
  "Online events end to end for enterprises, research institutes and media firms: registration, webinars, panels, keynotes, breakout rooms, moderated Q&A, polls, and streaming to YouTube and LinkedIn.";

/** Paths that are private or per-person and must never appear in search results. */
export function isPrivatePath(path: string) {
  return (
    /^\/(dashboard|admin|api|broadcast-view|invite|s|login)(\/|$)/.test(path) ||
    /^\/e\/[^/]+\/(live|join|registered|replay)(\/|$)/.test(path)
  );
}
