import Link from "next/link";
import type { Metadata } from "next";
import { RegisterForm } from "../auth-forms";

export const metadata: Metadata = { title: "Create account · SmartPark" };

export default function RegisterPage() {
  return (
    <>
      <h1 className="mb-4 text-xl font-semibold text-slate-900">Create a customer account</h1>
      <RegisterForm />
      <p className="mt-4 text-center text-sm text-slate-600">
        Already registered?{" "}
        <Link href="/login" className="font-medium text-blue-700 hover:underline">
          Log in
        </Link>
      </p>
    </>
  );
}
