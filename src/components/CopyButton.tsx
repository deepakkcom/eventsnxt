"use client";

import { useState } from "react";

/** Copies text to the clipboard and shows "Copied" briefly. */
export default function CopyButton({ text, label = "Copy", className = "" }: { text: string; label?: string; className?: string }) {
  const [copied, setCopied] = useState(false);
  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      // Older browsers or non-secure pages: select-and-copy fallback.
      const ta = document.createElement("textarea");
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      ta.remove();
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }
  return (
    <button type="button" onClick={copy} className={`btn-secondary shrink-0 py-1 ${className}`} aria-live="polite">
      {copied ? "Copied ✓" : label}
    </button>
  );
}
