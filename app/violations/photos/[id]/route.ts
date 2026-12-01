import { readFile } from "node:fs/promises";
import type { NextRequest } from "next/server";
import { getCurrentUser } from "@/lib/auth/dal";
import { getPhotoForViewer } from "@/services/violations";

/** Serves a violation photo to its reporter, security and admins. Everyone else gets 404. */
export async function GET(_req: NextRequest, ctx: RouteContext<"/violations/photos/[id]">) {
  const user = await getCurrentUser();
  if (!user) return new Response("Not found", { status: 404 });
  const { id } = await ctx.params;
  const photo = await getPhotoForViewer(user, id);
  if (!photo) return new Response("Not found", { status: 404 });
  let bytes: Buffer;
  try {
    bytes = await readFile(photo.filePath);
  } catch {
    return new Response("Not found", { status: 404 });
  }
  return new Response(new Uint8Array(bytes), {
    headers: {
      "Content-Type": photo.mimeType,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'",
    },
  });
}
