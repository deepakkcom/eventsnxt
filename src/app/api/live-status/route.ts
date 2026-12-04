import { liveStatus } from "@/lib/live-status";

export const dynamic = "force-dynamic";

/** Used by the GitHub "Live event guard" to hold deploys while events are running. */
export async function GET() {
  const s = await liveStatus();
  return Response.json(s, { headers: { "Cache-Control": "no-store" } });
}
