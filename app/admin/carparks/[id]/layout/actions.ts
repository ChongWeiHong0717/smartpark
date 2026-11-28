"use server";

import { requireRole } from "@/lib/auth/dal";
import { saveLayout, type SaveLayoutResult } from "@/services/layouts";

export async function saveLayoutAction(
  carparkId: number,
  expectedVersion: number,
  layout: unknown,
): Promise<SaveLayoutResult> {
  const admin = await requireRole("admin");
  return saveLayout(admin, carparkId, expectedVersion, layout);
}
