import Link from "next/link";
import type { Metadata } from "next";
import { LoginForm } from "../auth-forms";

export const metadata: Metadata = { title: "Log in · SmartPark" };

export default function LoginPage() {
  return (
    <>
      <h1 className="mb-4 text-xl font-semibold text-slate-900">Log in</h1>
      <LoginForm />
      <p className="mt-4 text-center text-sm text-slate-600">
        New customer?{" "}
        <Link href="/register" className="font-medium text-blue-700 hover:underline">
          Create an account
        </Link>
      </p>
    </>
  );
}
