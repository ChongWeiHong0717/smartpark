import { Suspense } from "react";
import { redirect } from "next/navigation";
import { ArrowRight, MapPinned, Navigation, Wallet, type LucideIcon } from "lucide-react";
import { Logo } from "@/components/logo";
import { LinkButton } from "@/components/booking";
import { getCurrentUser } from "@/lib/auth/dal";
import { homeFor } from "@/lib/roles";

const FEATURES: { icon: LucideIcon; title: string; text: string }[] = [
  { icon: Wallet, title: "Book ahead", text: "Top up credits and reserve your time slot before you even leave home." },
  { icon: MapPinned, title: "The best slot, assigned", text: "You get the free slot closest to the mall entrance, lift or escalator." },
  { icon: Navigation, title: "Route to your slot", text: "Follow the highlighted route from the entry gate straight to your space." },
];

export default function Home() {
  return (
    <div className="relative isolate flex flex-1 flex-col overflow-hidden">
      <div
        className="pointer-events-none absolute inset-x-0 -top-40 -z-10 h-[36rem] bg-[radial-gradient(ellipse_at_top,var(--accent-soft),transparent_65%)]"
        aria-hidden
      />
      <div
        className="pointer-events-none absolute top-24 left-1/2 -z-10 size-[28rem] -translate-x-1/2 rounded-full bg-violet-500/10 blur-3xl"
        aria-hidden
      />
      <header className="mx-auto flex w-full max-w-6xl items-center justify-between px-5 py-5">
        <Logo />
        <div className="flex gap-2">
          <LinkButton href="/login" tone="ghost" size="sm">
            Log in
          </LinkButton>
          <LinkButton href="/register" size="sm">
            Get started
          </LinkButton>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col items-center px-5 pt-12 pb-16 text-center sm:pt-20">
        <Suspense fallback={null}>
          <SignedInRedirect />
        </Suspense>
        <span className="inline-flex items-center gap-2 rounded-full border border-line bg-surface/70 px-3 py-1 text-xs font-medium text-muted shadow-xs backdrop-blur">
          <span className="size-1.5 rounded-full bg-success" aria-hidden />
          Live slot availability
        </span>
        <h1 className="mt-6 max-w-3xl text-4xl font-semibold tracking-tight text-balance text-fg sm:text-6xl">
          Parking, sorted{" "}
          <span className="bg-gradient-to-r from-indigo-500 to-violet-500 bg-clip-text text-transparent">before you arrive</span>
        </h1>
        <p className="mt-5 max-w-xl text-base text-pretty text-muted sm:text-lg">
          Reserve a space in advance, get a slot assigned automatically and follow the route straight to it.
        </p>
        <div className="mt-8 flex flex-col gap-3 sm:flex-row">
          <LinkButton href="/register">
            Create an account <ArrowRight className="size-4" aria-hidden />
          </LinkButton>
          <LinkButton href="/login" tone="secondary">
            I already have one
          </LinkButton>
        </div>

        <ul className="mt-20 grid w-full gap-4 text-left sm:grid-cols-3">
          {FEATURES.map(({ icon: Icon, title, text }) => (
            <li key={title} className="rounded-2xl border border-line bg-surface/80 p-5 shadow-card backdrop-blur">
              <span className="grid size-10 place-items-center rounded-xl bg-accent-soft text-accent-text">
                <Icon className="size-5" aria-hidden />
              </span>
              <h2 className="mt-4 font-semibold text-fg">{title}</h2>
              <p className="mt-1 text-sm text-muted">{text}</p>
            </li>
          ))}
        </ul>
      </main>

      <footer className="border-t border-line py-6 text-center text-xs text-subtle">
        SmartPark · Smart parking reservation and navigation
      </footer>
    </div>
  );
}

/** Sends signed-in users to their own area. */
async function SignedInRedirect() {
  const user = await getCurrentUser();
  if (user) redirect(homeFor(user.role));
  return null;
}
