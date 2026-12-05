"use client";

import KeynotePlayer from "./KeynotePlayer";
import AttendeeQA from "./AttendeeQA";
import { ReactionsOverlay } from "./Reactions";

/** What broadcast attendees see: the live stream, with Q&A and help beside it. */
export default function BroadcastViewer({
  sessionId,
  accessToken,
  playbackId,
  title,
  broadcasting,
  onStageHref,
}: {
  sessionId: string;
  accessToken: string;
  playbackId: string;
  title: string;
  broadcasting: boolean;
  onStageHref?: string;
}) {
  return (
    <main className="mx-auto grid max-w-7xl gap-4 p-4 lg:grid-cols-3 phone-landscape:grid-cols-3 phone-landscape:gap-2 phone-landscape:p-2">
      <div className="lg:col-span-2 phone-landscape:col-span-2">
        <div className="relative">
          {/* The player only loads once the broadcast is on, so nothing (e.g. a test) plays before then. */}
          {broadcasting ? (
            <KeynotePlayer playbackId={playbackId} title={title} />
          ) : (
            <div className="aspect-video w-full bg-black" />
          )}
          <ReactionsOverlay />
          {!broadcasting && (
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/70 text-center text-slate-200">
              <div>
                <p className="text-lg font-semibold">The broadcast will start shortly</p>
                <p className="text-sm text-slate-400">This page updates by itself.</p>
              </div>
            </div>
          )}
        </div>
        <p className="mt-2 text-sm text-slate-400">The stream runs a few seconds behind the speakers.</p>
      </div>
      <div className="h-[70vh] lg:h-[calc(100vh-7rem)] phone-landscape:h-[calc(100vh-4rem)]">
        <AttendeeQA sessionId={sessionId} accessToken={accessToken} onStageHref={onStageHref} />
      </div>
    </main>
  );
}
