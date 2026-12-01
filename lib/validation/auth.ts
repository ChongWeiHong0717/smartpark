import * as z from "zod";
import { isValidPlate, normalizePlate } from "@/lib/plates";

export const emailSchema = z
  .string({ error: "Email is required." })
  .trim()
  .toLowerCase()
  .max(191, { error: "Email is too long." })
  .pipe(z.email({ error: "Enter a valid email address." }));

export const passwordSchema = z
  .string({ error: "Password is required." })
  .min(8, { error: "Password must be at least 8 characters." })
  .max(128, { error: "Password must be at most 128 characters." });

export const nameSchema = z
  .string({ error: "Name is required." })
  .trim()
  .min(1, { error: "Name is required." })
  .max(100, { error: "Name must be at most 100 characters." });

export const plateSchema = z
  .string({ error: "Plate number is required." })
  .transform(normalizePlate)
  .refine(isValidPlate, {
    error: "Enter a valid plate number: up to 10 letters and digits including at least one digit, e.g. WXY 1234 or 11.",
  });

export const loginSchema = z.object({
  email: emailSchema,
  password: z
    .string({ error: "Password is required." })
    .min(1, { error: "Password is required." })
    .max(128, { error: "Password must be at most 128 characters." }),
});

export const registerSchema = z
  .object({
    name: nameSchema,
    email: emailSchema,
    password: passwordSchema,
    confirmPassword: z.string({ error: "Confirm your password." }),
  })
  .refine((v) => v.password === v.confirmPassword, {
    error: "Passwords do not match.",
    path: ["confirmPassword"],
  });

export const createSecurityUserSchema = z.object({
  name: nameSchema,
  email: emailSchema,
  password: passwordSchema,
});

export const vehicleSchema = z.object({ plateNumber: plateSchema });

export const idSchema = z.coerce.number().int().positive();

export type FieldErrors = Record<string, string[] | undefined>;

export type FormState = { ok?: boolean; message?: string; errors?: FieldErrors } | undefined;

/** Flattens a zod error into per-field messages for forms. */
export function fieldErrors(error: z.ZodError): FieldErrors {
  return z.flattenError(error).fieldErrors as FieldErrors;
}
