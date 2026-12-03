import { NextResponse, type NextRequest } from "next/server";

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
  return NextResponse.next();
}

export const config = {
  // Skip static assets.
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
