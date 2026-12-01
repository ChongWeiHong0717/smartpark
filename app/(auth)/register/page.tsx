import type { Metadata } from "next";
import { TextLink } from "@/components/ui";
import { RegisterForm } from "../auth-forms";

export const metadata: Metadata = { title: "Create account · SmartPark" };

export default function RegisterPage() {
  return (
    <>
      <h1 className="text-2xl font-semibold tracking-tight text-fg">Create your account</h1>
      <p className="mt-1 mb-8 text-sm text-muted">Customer accounts are free. Add your car and top up to start booking.</p>
      <RegisterForm />
      <p className="mt-6 text-center text-sm text-muted">
        Already registered? <TextLink href="/login">Log in</TextLink>
      </p>
    </>
  );
}
