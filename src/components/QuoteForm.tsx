"use client";

import { useActionState, useState } from "react";
import Link from "next/link";
import { requestQuote, type QuoteState } from "@/app/quote-actions";
import SubmitButton from "./SubmitButton";

const PERIOD = { month: "/ month", year: "/ year", once: "one-time" } as const;

export default function QuoteForm() {
  const [state, action] = useActionState<QuoteState, FormData>(requestQuote, { status: "idle" });
  const [billing, setBilling] = useState("monthly");
  const [recording, setRecording] = useState("0");

  if (state.status === "price") {
    return (
      <div className="card text-center">
        <p className="text-sm text-slate-500">Your price, {state.name}</p>
        <p className="mt-2 text-4xl font-bold">
          ₹{state.amount.toLocaleString("en-IN")}
          <span className="text-base font-normal text-slate-500"> {PERIOD[state.period]}</span>
        </p>
        <p className="mt-1 text-sm text-slate-500">+ 18% GST</p>
        <ul className="mx-auto mt-4 max-w-md space-y-1 text-left text-sm text-slate-700">
          {state.includes.map((i) => (
            <li key={i} className="flex gap-2"><span className="text-green-600">✓</span>{i}</li>
          ))}
        </ul>
        {state.planLabel && (
          <p className="mt-3 text-sm text-slate-700">
            That&apos;s our <strong>{state.planLabel}</strong> plan, which covers everything you described.
          </p>
        )}
        {state.period === "year" && <p className="mt-2 text-sm text-green-700">Includes 2 months free for annual billing.</p>}
        <p className="mt-4 text-sm text-slate-600">We&apos;ve emailed you a copy. Reply to it, or start right away:</p>
        <div className="mt-4 flex flex-wrap justify-center gap-3">
          <Link href="/signup" className="btn-primary">Create your workspace</Link>
          <button onClick={() => location.reload()} className="btn-secondary">Try other numbers</button>
        </div>
      </div>
    );
  }

  if (state.status === "manual") {
    return (
      <div className="card text-center">
        <h3 className="text-xl font-semibold">Thanks, {state.name}</h3>
        <p className="mt-2 text-slate-600">
          Events this size get a tailored setup, so we&apos;ll prepare your quote personally and reply within one working day.
          We&apos;ve emailed you a confirmation.
        </p>
      </div>
    );
  }

  return (
    <form action={action} className="card space-y-4">
      {state.status === "error" && <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{state.message}</p>}

      <div>
        <span className="label">How will you use EventsNxt?</span>
        <div className="grid grid-cols-3 gap-2 text-sm">
          {[
            ["monthly", "Monthly"],
            ["annual", "Annual (2 months free)"],
            ["one_time", "One event"],
          ].map(([v, l]) => (
            <label key={v} className={`cursor-pointer rounded-lg border px-3 py-2 text-center ${billing === v ? "border-indigo-500 bg-indigo-50 text-indigo-800" : "border-slate-300"}`}>
              <input type="radio" name="billing" value={v} checked={billing === v} onChange={() => setBilling(v)} className="sr-only" />
              {l}
            </label>
          ))}
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        {billing === "one_time" ? (
          <input type="hidden" name="events" value="1" />
        ) : (
          <div>
            <label className="label">Events per month</label>
            <input name="events" type="number" min={1} max={500} defaultValue={4} className="input" required />
          </div>
        )}
        <div>
          <label className="label">Attendees per event</label>
          <input name="attendees" type="number" min={1} defaultValue={200} className="input" required />
        </div>
        <div>
          <label className="label">Hours per event</label>
          <input name="hours" type="number" min={0.5} max={72} step={0.5} defaultValue={billing === "one_time" ? 4 : 1.5} key={billing} className="input" required />
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className="label">Recordings and replays</label>
          <select name="recordingMonths" value={recording} onChange={(e) => setRecording(e.target.value)} className="input">
            <option value="0">No recordings</option>
            <option value="1">Keep recordings 1 month</option>
            <option value="3">Keep recordings 3 months</option>
            <option value="6">Keep recordings 6 months</option>
            <option value="12">Keep recordings 12 months</option>
          </select>
        </div>
        <div>
          <label className="label">Who will watch replays?</label>
          <select name="replayPercent" defaultValue="20" disabled={recording === "0"} className="input disabled:bg-slate-100 disabled:text-slate-400">
            <option value="20">A few (up to 1 in 5 attendees)</option>
            <option value="50">About half the attendees</option>
            <option value="100">Nearly everyone</option>
          </select>
        </div>
        <div className="sm:col-span-2">
          <label className="label">Also stream live to YouTube, LinkedIn or Facebook?</label>
          <select name="streamPlatforms" defaultValue="0" className="input">
            <option value="0">No, only on EventsNxt</option>
            <option value="1">Yes, 1 platform</option>
            <option value="2">Yes, 2 platforms</option>
            <option value="3">Yes, 3 platforms</option>
          </select>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div><label className="label">Your name</label><input name="name" className="input" required /></div>
        <div><label className="label">Organization</label><input name="company" className="input" required /></div>
        <div><label className="label">Work email</label><input name="email" type="email" className="input" required /></div>
        <div><label className="label">Phone / WhatsApp (optional)</label><input name="phone" className="input" /></div>
      </div>
      <div>
        <label className="label">Anything else? (optional)</label>
        <textarea name="notes" rows={2} className="input" placeholder="e.g. multi-day conference, breakout rooms, recordings" />
      </div>
      {/* Honeypot for bots: hidden from people */}
      <input name="website" tabIndex={-1} autoComplete="off" className="hidden" aria-hidden="true" />

      <SubmitButton pendingText="Calculating…">Show my price</SubmitButton>
      <p className="text-center text-xs text-slate-500">We&apos;ll email you a copy. No spam.</p>
    </form>
  );
}
