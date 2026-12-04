"use client";

import { useEffect, useState } from "react";

/** A small message that fades away by itself (e.g. after leaving the stage). */
export default function Notice({ text }: { text: string }) {
  const [show, setShow] = useState(true);
  useEffect(() => {
    const id = setTimeout(() => setShow(false), 6000);
    // Drop the flag from the address so a refresh doesn't show it again.
    const url = new URL(window.location.href);
    url.searchParams.delete("moved");
    url.searchParams.delete("left");
    window.history.replaceState(null, "", url);
    return () => clearTimeout(id);
  }, []);
  if (!show) return null;
  return (
    <div className="fixed left-1/2 top-16 z-50 -translate-x-1/2 rounded-lg bg-slate-800 px-4 py-2 text-sm text-white shadow-lg ring-1 ring-slate-700" role="status">
      {text}
    </div>
  );
}
