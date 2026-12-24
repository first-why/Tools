import type { NextRequest } from "next/server";
import { expireSessionCookie } from "@/lib/auth";
import { jsonData } from "@/lib/api";

export async function POST(req: NextRequest) {
  return expireSessionCookie(jsonData({ ok: true }), req);
}
