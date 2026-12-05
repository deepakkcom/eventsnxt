import { NextResponse, type NextRequest } from "next/server";
import { isPrivatePath } from "@/lib/site";

/** Main address of the site. Every other domain we own redirects here. */
const PRIMARY_HOST = "eventsnxt.com";

/** Secondary domains (with or without www) that permanently redirect to the main one. */
const REDIRECT_HOSTS = new Set([
  "www.eventsnxt.com",
  "eventsnxt.in",
  "www.eventsnxt.in",
  "eventsnext.in",
  "www.eventsnext.in",
]);

export function middleware(req: NextRequest) {
  const host = (req.headers.get("host") ?? "").toLowerCase().split(":")[0];
  if (REDIRECT_HOSTS.has(host)) {
    const url = new URL(req.nextUrl.pathname + req.nextUrl.search, `https://${PRIMARY_HOST}`);
    return NextResponse.redirect(url, 308);
  }
  const res = NextResponse.next();
  // Keep private pages, and the Render copy of the site (*.onrender.com), out of search results.
  if (isPrivatePath(req.nextUrl.pathname) || host.endsWith(".onrender.com")) {
    res.headers.set("X-Robots-Tag", "noindex, nofollow");
  }
  return res;
}

export const config = {
  // Skip static assets.
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
