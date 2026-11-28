"use client";

import Link from "next/link";

export default function ErrorPage({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-4 p-6 text-center">
      <h1 className="text-xl font-semibold text-slate-900">Something went wrong</h1>
      <p className="text-slate-600">The request could not be completed.</p>
      <div className="flex gap-3">
        <button onClick={reset} className="rounded-lg border border-slate-300 px-4 py-2 hover:bg-slate-100">
          Try again
        </button>
        <Link href="/" className="rounded-lg bg-blue-600 px-4 py-2 text-white hover:bg-blue-700">
          Home
        </Link>
      </div>
    </main>
  );
}
