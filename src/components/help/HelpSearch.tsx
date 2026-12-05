"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { search } from "@/lib/help/search";
import type { SearchEntry } from "@/lib/help/index";

/** Instant search over all help articles (runs in the browser, no waiting). */
export default function HelpSearch({ index, categories }: { index: SearchEntry[]; categories: Record<string, string> }) {
  const params = useSearchParams();
  const router = useRouter();
  const [q, setQ] = useState(params.get("q") ?? "");
  const results = useMemo(() => search(index, q), [index, q]);

  // Keep ?q= in the address so a search can be shared or bookmarked.
  useEffect(() => {
    const t = setTimeout(() => router.replace(q ? `/help?q=${encodeURIComponent(q)}` : "/help", { scroll: false }), 400);
    return () => clearTimeout(t);
  }, [q, router]);

  return (
    <div>
      <input
        type="search"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder="Search help, e.g. YouTube stream key, camera, replay"
        aria-label="Search help"
        className="input w-full py-3 text-base"
      />
      {q.trim() && (
        <div className="mt-4" aria-live="polite">
          {results.length === 0 ? (
            <p className="text-sm text-slate-600">
              Nothing found for &ldquo;{q}&rdquo;. Try fewer or different words, or{" "}
              <Link href="/help/contact-support" className="text-indigo-600 hover:underline">
                contact support
              </Link>
              .
            </p>
          ) : (
            <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200 bg-white">
              {results.slice(0, 12).map((a) => (
                <li key={a.slug}>
                  <Link href={`/help/${a.slug}`} className="block px-4 py-3 hover:bg-slate-50">
                    <span className="font-medium text-slate-900">{a.title}</span>
                    <span className="ml-2 text-xs text-slate-400">{categories[a.category]}</span>
                    <span className="mt-0.5 block text-sm text-slate-600">{a.summary}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
