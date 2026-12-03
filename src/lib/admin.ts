import "server-only";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";

/** Platform admins: comma-separated emails in the ADMIN_EMAILS setting on Render. */
export function isAdminEmail(email: string) {
  const list = (process.env.ADMIN_EMAILS ?? "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
  return list.includes(email.toLowerCase());
}

/** For admin pages: anyone who isn't an admin gets a plain 404. */
export async function requireAdmin() {
  const ctx = await requireUser();
  if (!isAdminEmail(ctx.user.email)) notFound();
  return ctx;
}
