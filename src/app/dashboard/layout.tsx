import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { PLANS } from "@/lib/plans";
import { logout, switchWorkspace } from "../actions";
import { can, ROLE_LABELS, type Role } from "@/lib/permissions";
import { isAdminEmail } from "@/lib/admin";

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const { user, workspace, role, workspaces } = await requireUser();
  return (
    <div className="min-h-screen">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-3">
          <div className="flex items-center gap-6">
            <Link href="/dashboard" className="font-bold">EventsNxt</Link>
            <Link href="/dashboard" className="text-sm text-slate-600 hover:text-slate-900">Events</Link>
            <Link href="/dashboard/team" className="text-sm text-slate-600 hover:text-slate-900">Team</Link>
            <Link href="/help" target="_blank" className="text-sm text-slate-600 hover:text-slate-900">Help</Link>
            {can(role, "settings") && <Link href="/dashboard/settings" className="text-sm text-slate-600 hover:text-slate-900">Settings</Link>}
            {can(role, "billing") && <Link href="/dashboard/billing" className="text-sm text-slate-600 hover:text-slate-900">Billing</Link>}
            {isAdminEmail(user.email) && (
              <Link href="/admin" className="text-sm font-medium text-indigo-600 hover:text-indigo-800">Admin</Link>
            )}
          </div>
          <div className="flex items-center gap-4 text-sm">
            {workspaces.length > 1 ? (
              <details className="relative">
                <summary className="cursor-pointer list-none text-slate-600 hover:text-slate-900">
                  {workspace.name} ▾ <span className="badge">{ROLE_LABELS[role as Role]}</span>
                </summary>
                <div className="absolute right-0 z-20 mt-2 w-64 rounded-lg border border-slate-200 bg-white p-1 shadow-lg">
                  {workspaces.map((w) => (
                    <form key={w.id} action={switchWorkspace.bind(null, w.id)}>
                      <button className={`w-full rounded px-3 py-2 text-left text-sm hover:bg-slate-50 ${w.id === workspace.id ? "font-semibold" : ""}`}>
                        {w.name} <span className="text-xs text-slate-400">{ROLE_LABELS[w.role as Role]}</span>
                      </button>
                    </form>
                  ))}
                </div>
              </details>
            ) : (
              <span className="text-slate-600">
                {workspace.name} · <span className="badge">{PLANS[workspace.plan].label}</span>
                {role !== "owner" && <span className="badge ml-1">{ROLE_LABELS[role as Role]}</span>}
              </span>
            )}
            <span className="text-slate-500">{user.name}</span>
            <form action={logout}><button className="text-slate-500 hover:text-slate-900">Log out</button></form>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-6 py-8">{children}</main>
    </div>
  );
}
