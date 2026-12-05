"use client";

import { useState } from "react";
import { OTHER_PRESETS, STREAM_PLATFORMS, type StreamPlatform } from "@/lib/stream-platforms";
import SubmitButton from "@/components/SubmitButton";

const chip = (on: boolean) =>
  `cursor-pointer rounded-full border px-3 py-1 text-xs font-medium ${
    on ? "border-indigo-600 bg-indigo-50 text-indigo-700" : "border-slate-300 text-slate-600 hover:bg-slate-50"
  }`;

/** Add-a-platform form: the server URL fills in where the platform uses a fixed one. */
export default function StreamTargetForm({ action }: { action: (formData: FormData) => void | Promise<void> }) {
  const [platform, setPlatform] = useState<StreamPlatform>("youtube");
  const [preset, setPreset] = useState<string | null>(null);
  const [label, setLabel] = useState("");
  const [url, setUrl] = useState("");
  const p = STREAM_PLATFORMS[platform];
  const other = OTHER_PRESETS.find((x) => x.name === preset);
  const fixedUrl = platform === "custom" ? "" : p.defaultUrl;

  function choosePreset(name: string) {
    const x = OTHER_PRESETS.find((o) => o.name === name)!;
    setPreset(name);
    setLabel(name);
    setUrl(x.url);
  }

  return (
    <form action={action} className="mt-2 space-y-2 rounded-md border border-slate-200 bg-white p-3">
      <div className="flex flex-wrap gap-2">
        {(Object.keys(STREAM_PLATFORMS) as StreamPlatform[]).map((k) => (
          <label key={k} className={chip(platform === k)}>
            <input type="radio" name="platform" value={k} checked={platform === k} onChange={() => setPlatform(k)} className="sr-only" />
            {STREAM_PLATFORMS[k].label}
          </label>
        ))}
      </div>
      {platform === "custom" && (
        <div className="flex flex-wrap gap-1.5">
          {OTHER_PRESETS.map((o) => (
            <button key={o.name} type="button" onClick={() => choosePreset(o.name)} className={chip(preset === o.name)}>
              {o.name}
            </button>
          ))}
        </div>
      )}
      <p className="text-xs text-slate-500">{platform === "custom" && other ? other.help : p.help}</p>
      {fixedUrl ? (
        <input type="hidden" name="url" value={fixedUrl} />
      ) : (
        <input
          name="url"
          required
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          placeholder="Stream URL, e.g. rtmps://…"
          className="input py-1 font-mono text-xs"
        />
      )}
      <div className="flex flex-wrap gap-2">
        <input name="streamKey" type="password" required autoComplete="off" placeholder="Stream key (not the URL)" className="input max-w-xs flex-1 py-1 font-mono text-xs" />
        {platform === "custom" && (
          <input name="label" value={label} onChange={(e) => setLabel(e.target.value)} placeholder="Platform name, e.g. Vimeo" className="input w-48 py-1 text-xs" />
        )}
        <SubmitButton className="btn-secondary py-1" pendingText="Adding…">
          Add {platform === "custom" ? label || "platform" : p.label}
        </SubmitButton>
      </div>
    </form>
  );
}
