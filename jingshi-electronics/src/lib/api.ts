import { NextResponse } from "next/server";
import type { AdminUser } from "@prisma/client";
import { getSession } from "@/lib/auth";
import { isInternalRole } from "@/lib/roles";

export type AuthUser = Pick<
  AdminUser,
  "id" | "username" | "name" | "role" | "active"
>;

const JSON_UTF8 = {
  "Content-Type": "application/json; charset=utf-8",
} as const;

export function jsonData(data: unknown, init?: ResponseInit) {
  const headers = new Headers(init?.headers);
  if (!headers.has("Content-Type")) {
    headers.set("Content-Type", JSON_UTF8["Content-Type"]);
  }
  if (!headers.has("Cache-Control"))
    headers.set("Cache-Control", "private, no-store");
  return NextResponse.json(data, { ...init, headers });
}

export async function requireAdminApi(options?: { adminOnly?: boolean }) {
  const session = await getSession();
  if (!session) {
    return {
      session: null as null,
      user: null as null,
      error: jsonError("未登录", 401),
    };
  }

  const user = session;
  if (!isInternalRole(user.role)) {
    return {
      session: null as null,
      user: null as null,
      error: jsonError("访客不能进入后台", 403),
    };
  }

  if (options?.adminOnly && user.role !== "admin") {
    return {
      session: null as null,
      user: null as null,
      error: jsonError("需要管理员权限", 403),
    };
  }

  return { session, user, error: null as null };
}

export function jsonError(message: string, status = 400) {
  return jsonData({ error: message }, { status });
}

export function isAdmin(user: AuthUser) {
  return user.role === "admin";
}
