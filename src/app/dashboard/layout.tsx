import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { PLANS } from "@/lib/plans";
import { logout } from "../actions";
import { isAdminEmail } from "@/lib/admin";

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const { user, workspace } = await requireUser();
  return (
    <div className="min-h-screen">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-3">
          <div className="flex items-center gap-6">
            <Link href="/dashboard" className="font-bold">EventsNxt</Link>
            <Link href="/dashboard" className="text-sm text-slate-600 hover:text-slate-900">Events</Link>
            <Link href="/dashboard/settings" className="text-sm text-slate-600 hover:text-slate-900">Settings</Link>
            <Link href="/dashboard/billing" className="text-sm text-slate-600 hover:text-slate-900">Billing</Link>
            {isAdminEmail(user.email) && (
              <Link href="/admin" className="text-sm font-medium text-indigo-600 hover:text-indigo-800">Admin</Link>
            )}
          </div>
          <div className="flex items-center gap-4 text-sm">
            <span className="text-slate-600">
              {workspace.name} · <span className="badge">{PLANS[workspace.plan].label}</span>
            </span>
            <span className="text-slate-500">{user.name}</span>
            <form action={logout}><button className="text-slate-500 hover:text-slate-900">Log out</button></form>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-6 py-8">{children}</main>
    </div>
  );
}
