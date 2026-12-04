import { eq } from "drizzle-orm";
import { db, sessions } from "@/db";
import { isStageLayout } from "@/lib/stage-layout";
import BroadcastTemplate from "@/components/BroadcastTemplate";

export const dynamic = "force-dynamic";
export const metadata = { robots: { index: false } };

/**
 * Opened by LiveKit's recorder when a broadcast starts (see startStageBroadcast).
 * It's useless without the recorder's room token, so it needs no login.
 */
export default async function BroadcastViewPage({
  params,
  searchParams,
}: {
  params: Promise<{ sessionId: string }>;
  searchParams: Promise<{ url?: string; token?: string }>;
}) {
  const { sessionId } = await params;
  const { url, token } = await searchParams;
  if (!url || !token || !/^[0-9a-f-]{36}$/i.test(sessionId)) {
    return <p style={{ padding: 32, fontFamily: "sans-serif" }}>This page is used by the broadcast recorder.</p>;
  }
  const [s] = await db
    .select({ layout: sessions.stageLayout, spotlight: sessions.spotlightIdentity })
    .from(sessions)
    .where(eq(sessions.id, sessionId))
    .limit(1);
  const initialLayout = { layout: s && isStageLayout(s.layout) ? s.layout : ("speaker" as const), spotlight: s?.spotlight ?? null };
  return <BroadcastTemplate url={url} token={token} initialLayout={initialLayout} />;
}
