import Link from "next/link";
import type { ReactNode } from "react";

export default function HelpLayout({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-screen bg-slate-50">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-6 py-4">
          <div className="flex items-center gap-3">
            <Link href="/" className="text-lg font-bold">EventsNxt</Link>
            <Link href="/help" className="text-sm font-medium text-indigo-600">Help centre</Link>
          </div>
          <nav className="flex items-center gap-3">
            <Link href="/pricing" className="hidden text-sm text-slate-600 hover:text-slate-900 sm:inline">Pricing</Link>
            <Link href="/dashboard" className="btn-secondary">Dashboard</Link>
          </nav>
        </div>
      </header>
      <main className="mx-auto max-w-5xl px-6 py-10">{children}</main>
    </div>
  );
}
