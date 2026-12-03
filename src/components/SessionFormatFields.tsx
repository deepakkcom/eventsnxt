"use client";

import { useState } from "react";

/** Format picker for "Add session"; the breakout room count only shows for breakouts. */
export default function SessionFormatFields() {
  const [type, setType] = useState("webinar");
  return (
    <>
      <div>
        <label className="label">Format</label>
        <select name="type" className="input" value={type} onChange={(e) => setType(e.target.value)}>
          <option value="webinar">Webinar / talk</option>
          <option value="panel">Panel discussion</option>
          <option value="keynote">Keynote</option>
          <option value="breakout">Breakout rooms</option>
        </select>
      </div>
      {type === "breakout" && (
        <div>
          <label className="label">Number of breakout rooms</label>
          <input name="breakoutRooms" type="number" min={1} max={50} defaultValue={4} className="input" />
          <p className="mt-1 text-xs text-slate-500">You can add or rename rooms later.</p>
        </div>
      )}
    </>
  );
}
