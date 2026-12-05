import { ImageResponse } from "next/og";
import { getPublicEvent } from "@/lib/public";

export const alt = "Event on EventsNxt";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

function when(start: Date, tz: string) {
  try {
    return new Intl.DateTimeFormat("en-IN", { timeZone: tz, weekday: "short", day: "numeric", month: "long", year: "numeric", hour: "numeric", minute: "2-digit", timeZoneName: "short" }).format(start);
  } catch {
    return start.toUTCString();
  }
}

/** Preview image for an event link: title, date and organiser in the organiser's colour. */
export default async function Image({ params }: { params: Promise<{ slug: string }> }) {
  const data = await getPublicEvent((await params).slug);
  const title = data?.event.title ?? "Online event";
  const org = data?.workspace.name ?? "EventsNxt";
  const color = /^#[0-9a-f]{6}$/i.test(data?.workspace.brandColor ?? "") ? data!.workspace.brandColor : "#4f46e5";
  return new ImageResponse(
    (
      <div style={{ height: "100%", width: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between", padding: 72, background: color, color: "white", fontFamily: "sans-serif" }}>
        <div style={{ display: "flex", fontSize: 30, opacity: 0.9 }}>{org} presents · Online event</div>
        <div style={{ display: "flex", flexDirection: "column" }}>
          <div style={{ fontSize: title.length > 60 ? 56 : 72, fontWeight: 800, lineHeight: 1.08 }}>{title}</div>
          {data && <div style={{ fontSize: 34, marginTop: 28 }}>{when(data.event.startsAt, data.event.timezone)}</div>}
        </div>
        <div style={{ display: "flex", justifyContent: "space-between", fontSize: 28, opacity: 0.85 }}>
          <span>Register free</span>
          <span>eventsnxt.com</span>
        </div>
      </div>
    ),
    size,
  );
}
