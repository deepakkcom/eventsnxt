import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "EventsNxt — online events, end to end",
  description: "Registration, webinars, panels, keynotes and breakout rooms in one platform.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
