"use client";

import Link from "next/link";
import { RotateCcw, TriangleAlert } from "lucide-react";
import { buttonClass } from "@/components/ui";

export default function ErrorPage({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-3 p-6 text-center">
      <span className="grid size-14 place-items-center rounded-2xl bg-danger-soft text-danger">
        <TriangleAlert className="size-7" aria-hidden />
      </span>
      <h1 className="mt-2 text-xl font-semibold tracking-tight text-fg">Something went wrong</h1>
      <p className="text-muted">The request could not be completed.</p>
      <div className="mt-3 flex gap-3">
        <button onClick={reset} className={buttonClass("secondary")}>
          <RotateCcw className="size-4" aria-hidden /> Try again
        </button>
        <Link href="/" className={buttonClass("primary")}>
          Home
        </Link>
      </div>
    </main>
  );
}
