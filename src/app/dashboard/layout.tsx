import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { PLANS } from "@/lib/plans";
import { logout, switchWorkspace } from "../actions";
import { can, ROLE_LABELS, type Role } from "@/lib/permissions";
import { isAdminEmail } from "@/lib/admin";
import MobileMenu from "@/components/MobileMenu";

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const { user, workspace, role, workspaces } = await requireUser();
  const links = [
    { href: "/dashboard", label: "Events" },
    { href: "/dashboard/team", label: "Team" },
    ...(can(role, "settings") ? [{ href: "/dashboard/settings", label: "Settings" }] : []),
    ...(can(role, "billing") ? [{ href: "/dashboard/billing", label: "Billing" }] : []),
  ];
  const admin = isAdminEmail(user.email);
  const planBadge = <span className="badge">{PLANS[workspace.plan].label}</span>;
  const roleBadge = role !== "owner" && <span className="badge">{ROLE_LABELS[role as Role]}</span>;

  const switcher = (
    <>
      {workspaces.map((w) => (
        <form key={w.id} action={switchWorkspace.bind(null, w.id)}>
          <button className={`w-full rounded px-3 py-2 text-left text-sm hover:bg-slate-50 ${w.id === workspace.id ? "font-semibold" : ""}`}>
            {w.name} <span className="text-xs text-slate-400">{ROLE_LABELS[w.role as Role]}</span>
          </button>
        </form>
      ))}
    </>
  );

  return (
    <div className="min-h-screen">
      <header className="relative border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex min-w-0 items-center gap-6">
            <Link href="/dashboard" className="font-bold">EventsNxt</Link>
            {/* Laptops and tablets: full menu in the header. */}
            <nav className="hidden items-center gap-6 md:flex">
              {links.map((l) => (
                <Link key={l.href} href={l.href} className="text-sm text-slate-600 hover:text-slate-900">{l.label}</Link>
              ))}
              <Link href="/help" target="_blank" className="text-sm text-slate-600 hover:text-slate-900">Help</Link>
              {admin && <Link href="/admin" className="text-sm font-medium text-indigo-600 hover:text-indigo-800">Admin</Link>}
            </nav>
          </div>

          <div className="hidden items-center gap-4 text-sm md:flex">
            {workspaces.length > 1 ? (
              <details className="relative">
                <summary className="cursor-pointer list-none text-slate-600 hover:text-slate-900">
                  {workspace.name} ▾ <span className="badge">{ROLE_LABELS[role as Role]}</span>
                </summary>
                <div className="absolute right-0 z-20 mt-2 w-64 rounded-lg border border-slate-200 bg-white p-1 shadow-lg">{switcher}</div>
              </details>
            ) : (
              <span className="flex items-center gap-1 text-slate-600">
                {workspace.name} · {planBadge} {roleBadge}
              </span>
            )}
            <span className="text-slate-500">{user.name}</span>
            <form action={logout}><button className="text-slate-500 hover:text-slate-900">Log out</button></form>
          </div>

          {/* Phones: workspace name and a ☰ menu. */}
          <div className="flex min-w-0 items-center gap-2 md:hidden">
            <span className="truncate text-sm text-slate-600">{workspace.name}</span>
            <MobileMenu>
              <nav className="flex flex-col py-2">
                {links.map((l) => (
                  <Link key={l.href} href={l.href} className="rounded px-3 py-2.5 text-slate-700 hover:bg-slate-50">{l.label}</Link>
                ))}
                <Link href="/help" target="_blank" className="rounded px-3 py-2.5 text-slate-700 hover:bg-slate-50">Help ↗</Link>
                {admin && <Link href="/admin" className="rounded px-3 py-2.5 font-medium text-indigo-600 hover:bg-slate-50">Admin</Link>}
              </nav>
              {workspaces.length > 1 && (
                <div className="border-t border-slate-100 pt-2">
                  <p className="px-3 py-1 text-xs font-medium uppercase tracking-wide text-slate-400">Switch workspace</p>
                  {switcher}
                </div>
              )}
              <div className="mt-2 flex items-center justify-between border-t border-slate-100 px-3 pt-3 text-sm">
                <span className="flex min-w-0 items-center gap-1 text-slate-600">
                  <span className="truncate">{user.name}</span> {planBadge} {roleBadge}
                </span>
                <form action={logout}><button className="text-slate-500 hover:text-slate-900">Log out</button></form>
              </div>
            </MobileMenu>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6 sm:py-8">{children}</main>
    </div>
  );
}
