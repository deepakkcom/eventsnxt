import { ImageResponse } from "next/og";

export const alt = "EventsNxt: online events, end to end";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

/** Default preview when the site is shared on LinkedIn, WhatsApp, X… */
export default function Image() {
  return new ImageResponse(
    (
      <div style={{ height: "100%", width: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between", padding: 72, background: "linear-gradient(135deg, #312e81 0%, #4f46e5 60%, #6366f1 100%)", color: "white", fontFamily: "sans-serif" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 18, fontSize: 40, fontWeight: 700 }}>
          <div style={{ width: 64, height: 64, borderRadius: 14, background: "white", color: "#4f46e5", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 44 }}>E</div>
          EventsNxt
        </div>
        <div style={{ display: "flex", flexDirection: "column" }}>
          <div style={{ fontSize: 76, fontWeight: 800, lineHeight: 1.05 }}>Online events, end to end</div>
          <div style={{ fontSize: 32, marginTop: 24, opacity: 0.9 }}>Registration · Webinars · Panels · Keynotes · Q&amp;A · Polls · YouTube &amp; LinkedIn streaming</div>
        </div>
        <div style={{ fontSize: 28, opacity: 0.8 }}>eventsnxt.com</div>
      </div>
    ),
    size,
  );
}
