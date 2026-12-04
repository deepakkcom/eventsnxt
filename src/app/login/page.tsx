import Link from "next/link";
import { login } from "../actions";

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ error?: string; next?: string }> }) {
  const { error, next } = await searchParams;
  return (
    <main className="mx-auto max-w-md px-6 py-16">
      <h1 className="text-2xl font-bold">Log in</h1>
      {error && <p className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
      {next?.startsWith("/invite/") && (
        <p className="mt-4 rounded-lg bg-indigo-50 p-3 text-sm text-indigo-800">Log in to accept your team invitation.</p>
      )}
      <form action={login} className="card mt-6 space-y-4">
        <input type="hidden" name="next" value={next ?? ""} />
        <div><label className="label">Email</label><input name="email" type="email" className="input" required /></div>
        <div><label className="label">Password</label><input name="password" type="password" className="input" required /></div>
        <button className="btn-primary w-full">Log in</button>
      </form>
      <p className="mt-4 text-sm text-slate-600">New here? <Link href="/signup" className="text-indigo-600">Create a workspace</Link></p>
    </main>
  );
}
