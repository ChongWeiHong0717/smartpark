import type { Metadata } from "next";
import { TextLink } from "@/components/ui";
import { LoginForm } from "../auth-forms";

export const metadata: Metadata = { title: "Log in · SmartPark" };

export default function LoginPage() {
  return (
    <>
      <h1 className="text-2xl font-semibold tracking-tight text-fg">Welcome back</h1>
      <p className="mt-1 mb-8 text-sm text-muted">Log in to manage your bookings and credits.</p>
      <LoginForm />
      <p className="mt-6 text-center text-sm text-muted">
        New customer? <TextLink href="/register">Create an account</TextLink>
      </p>
    </>
  );
}
