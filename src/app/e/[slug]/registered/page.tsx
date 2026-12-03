import Link from "next/link";

export default async function Registered({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ t?: string; pending?: string; already?: string }>;
}) {
  const { slug } = await params;
  const { t, pending, already } = await searchParams;
  return (
    <main className="mx-auto max-w-lg px-6 py-20 text-center">
      <div className="card">
        {already ? (
          <>
            <h1 className="text-2xl font-bold">You&apos;re already registered</h1>
            <p className="mt-3 text-slate-600">Check your inbox for your personal join link.</p>
          </>
        ) : pending ? (
          <>
            <h1 className="text-2xl font-bold">Request received</h1>
            <p className="mt-3 text-slate-600">The organizer will review it and email you a join link.</p>
          </>
        ) : (
          <>
            <h1 className="text-2xl font-bold">You&apos;re registered 🎉</h1>
            <p className="mt-3 text-slate-600">We&apos;ve emailed your personal join link. You can also open your event lobby now:</p>
            {t && <Link href={`/e/${slug}/join?t=${t}`} className="btn-primary mt-6">Open my lobby</Link>}
          </>
        )}
      </div>
    </main>
  );
}
