import Link from "next/link";
import { signup } from "../actions";

export default async function SignupPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  return (
    <main className="mx-auto max-w-md px-6 py-16">
      <h1 className="text-2xl font-bold">Create your workspace</h1>
      <p className="mt-1 text-sm text-slate-600">Free plan: 2 events, up to 100 attendees each.</p>
      {error && <p className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
      <form action={signup} className="card mt-6 space-y-4">
        <div><label className="label">Your name</label><input name="name" className="input" required /></div>
        <div><label className="label">Organization</label><input name="company" className="input" required /></div>
        <div><label className="label">Work email</label><input name="email" type="email" className="input" required /></div>
        <div><label className="label">Password</label><input name="password" type="password" minLength={8} className="input" required /></div>
        <button className="btn-primary w-full">Create workspace</button>
      </form>
      <p className="mt-4 text-sm text-slate-600">Already have an account? <Link href="/login" className="text-indigo-600">Log in</Link></p>
    </main>
  );
}
