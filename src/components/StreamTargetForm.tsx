"use client";

import { useState } from "react";
import { STREAM_PLATFORMS, type StreamPlatform } from "@/lib/stream-platforms";
import SubmitButton from "@/components/SubmitButton";

/** Add-a-platform form: the server URL fills in for YouTube and Facebook. */
export default function StreamTargetForm({ action }: { action: (formData: FormData) => void | Promise<void> }) {
  const [platform, setPlatform] = useState<StreamPlatform>("youtube");
  const p = STREAM_PLATFORMS[platform];
  const needsUrl = !p.defaultUrl;
  return (
    <form action={action} className="mt-2 space-y-2 rounded-md border border-slate-200 bg-white p-3">
      <div className="flex flex-wrap gap-2">
        {(Object.keys(STREAM_PLATFORMS) as StreamPlatform[]).map((k) => (
          <label
            key={k}
            className={`cursor-pointer rounded-full border px-3 py-1 text-xs font-medium ${
              platform === k ? "border-indigo-600 bg-indigo-50 text-indigo-700" : "border-slate-300 text-slate-600 hover:bg-slate-50"
            }`}
          >
            <input type="radio" name="platform" value={k} checked={platform === k} onChange={() => setPlatform(k)} className="sr-only" />
            {STREAM_PLATFORMS[k].label}
          </label>
        ))}
      </div>
      <p className="text-xs text-slate-500">{p.help}</p>
      {needsUrl ? (
        <input key={platform} name="url" required placeholder="Stream URL, e.g. rtmps://…" className="input py-1 font-mono text-xs" />
      ) : (
        <input type="hidden" name="url" value={p.defaultUrl} />
      )}
      <div className="flex flex-wrap gap-2">
        <input name="streamKey" type="password" required autoComplete="off" placeholder="Stream key" className="input max-w-xs flex-1 py-1 font-mono text-xs" />
        {platform === "custom" && <input name="label" placeholder="Name, e.g. Vimeo" className="input w-40 py-1 text-xs" />}
        <SubmitButton className="btn-secondary py-1" pendingText="Adding…">Add {p.label === "Other (RTMP)" ? "platform" : p.label}</SubmitButton>
      </div>
    </form>
  );
}
