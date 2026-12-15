import { timingSafeEqual } from "node:crypto";
import { getConfig } from "@/lib/config";

export function isAdmin(req: Request): boolean {
  const expected = getConfig().ADMIN_TOKEN;
  if (!expected) return false;
  const provided = req.headers.get("x-admin-token") ?? "";
  const a = Buffer.from(expected);
  const b = Buffer.from(provided);
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

export function requireAdmin(req: Request): Response | null {
  if (isAdmin(req)) return null;
  return Response.json({ error: "unauthorized" }, { status: 401 });
}
