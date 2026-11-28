import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/dal";
import { homeFor } from "@/lib/roles";

export default function Home() {
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-6 bg-slate-50 p-6 text-center">
      <h1 className="text-3xl font-bold text-blue-700">SmartPark</h1>
      <p className="max-w-md text-slate-600">
        Reserve a parking space in advance, get your slot assigned automatically and follow the route straight to it.
      </p>
      <Suspense fallback={null}>
        <SignedInRedirect />
      </Suspense>
      <div className="flex gap-3">
        <Link href="/login" className="rounded-lg bg-blue-600 px-5 py-2.5 font-medium text-white hover:bg-blue-700">
          Log in
        </Link>
        <Link
          href="/register"
          className="rounded-lg border border-slate-300 bg-white px-5 py-2.5 font-medium text-slate-800 hover:bg-slate-100"
        >
          Register
        </Link>
      </div>
    </main>
  );
}

/** Sends signed-in users to their own area. */
async function SignedInRedirect() {
  const user = await getCurrentUser();
  if (user) redirect(homeFor(user.role));
  return null;
}
