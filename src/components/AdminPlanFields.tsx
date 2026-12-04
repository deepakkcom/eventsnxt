"use client";

import { useState } from "react";

type PlanInfo = { key: string; label: string; maxEvents: number; maxAttendeesPerEvent: number; months: number; replayMonths: number; teamSeats: number; streamTargets: number };

/**
 * Plan picker for the admin form. Choosing a plan fills in its default limits and
 * duration; the numbers stay editable for custom deals.
 */
export default function AdminPlanFields({
  plans,
  current,
}: {
  plans: PlanInfo[];
  current: { plan: string; maxEvents: number; maxAttendeesPerEvent: number; replayMonths: number; maxSeats: number; maxStreamTargets: number };
}) {
  const [plan, setPlan] = useState(current.plan);
  const [maxEvents, setMaxEvents] = useState(String(current.maxEvents));
  const [maxAttendees, setMaxAttendees] = useState(String(current.maxAttendeesPerEvent));
  const [months, setMonths] = useState("0");
  const [replayMonths, setReplayMonths] = useState(String(current.replayMonths));
  const [seats, setSeats] = useState(String(current.maxSeats));
  const [targets, setTargets] = useState(String(current.maxStreamTargets));

  function choose(key: string) {
    setPlan(key);
    const p = plans.find((x) => x.key === key);
    if (!p) return;
    setMaxEvents(String(p.maxEvents));
    setMaxAttendees(String(p.maxAttendeesPerEvent));
    setMonths(String(p.months));
    setReplayMonths(String(p.replayMonths));
    setSeats(String(p.teamSeats));
    setTargets(String(p.streamTargets));
  }

  return (
    <>
      <label className="text-xs text-slate-500">Plan
        <select name="plan" value={plan} onChange={(e) => choose(e.target.value)} className="input mt-0.5 w-36 py-1">
          {plans.map((p) => <option key={p.key} value={p.key}>{p.label}</option>)}
        </select>
      </label>
      <label className="text-xs text-slate-500">Events
        <input name="maxEvents" type="number" min={0} value={maxEvents} onChange={(e) => setMaxEvents(e.target.value)} className="input mt-0.5 w-20 py-1" />
      </label>
      <label className="text-xs text-slate-500">Attendees/event
        <input name="maxAttendeesPerEvent" type="number" min={0} value={maxAttendees} onChange={(e) => setMaxAttendees(e.target.value)} className="input mt-0.5 w-24 py-1" />
      </label>
      <label className="text-xs text-slate-500">Team seats
        <input name="maxSeats" type="number" min={1} value={seats} onChange={(e) => setSeats(e.target.value)} className="input mt-0.5 w-16 py-1" />
      </label>
      <label className="text-xs text-slate-500">Stream to platforms
        <input name="maxStreamTargets" type="number" min={0} max={6} value={targets} onChange={(e) => setTargets(e.target.value)} className="input mt-0.5 w-16 py-1" />
      </label>
      <label className="text-xs text-slate-500">Replays kept (months)
        <input name="replayMonths" type="number" min={0} max={36} value={replayMonths} onChange={(e) => setReplayMonths(e.target.value)} className="input mt-0.5 w-20 py-1" />
      </label>
      <label className="text-xs text-slate-500">Plan months
        <input name="months" type="number" min={0} max={36} value={months} onChange={(e) => setMonths(e.target.value)} className="input mt-0.5 w-16 py-1" />
      </label>
    </>
  );
}
