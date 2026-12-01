import type { ReactNode } from "react";
import { CircleCheck } from "lucide-react";
import { Logo } from "@/components/logo";

const POINTS = [
  "Reserve a slot in a few taps",
  "Get the space closest to the entrance",
  "Follow the route from the entry gate",
  "Pay with credits, no queue at the exit",
];

export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="grid flex-1 lg:grid-cols-2">
      <aside className="relative hidden overflow-hidden bg-gradient-to-br from-indigo-600 via-indigo-500 to-violet-600 p-12 text-white lg:flex lg:flex-col lg:justify-between">
        <div className="pointer-events-none absolute -top-24 -right-24 size-96 rounded-full bg-surface/10" aria-hidden />
        <div className="pointer-events-none absolute -bottom-32 -left-16 size-96 rounded-full bg-surface/5" aria-hidden />
        <div className="relative flex items-center gap-2.5 text-lg font-semibold">
          <span className="grid size-9 place-items-center rounded-xl bg-surface/15 font-bold ring-1 ring-white/25">P</span>
          SmartPark
        </div>
        <div className="relative">
          <h2 className="max-w-md text-3xl font-semibold tracking-tight">Your parking space, waiting for you.</h2>
          <ul className="mt-8 flex flex-col gap-3 text-indigo-50">
            {POINTS.map((p) => (
              <li key={p} className="flex items-center gap-3">
                <CircleCheck className="size-5 text-indigo-200" aria-hidden />
                {p}
              </li>
            ))}
          </ul>
        </div>
        <p className="relative text-sm text-indigo-200">Smart parking reservation and navigation</p>
      </aside>
      <main className="flex flex-col items-center justify-center px-5 py-12">
        <div className="mb-8 lg:hidden">
          <Logo size="lg" />
        </div>
        <div className="w-full max-w-sm">{children}</div>
      </main>
    </div>
  );
}
