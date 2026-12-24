import { NextRequest, NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { jsonError, requireAdminApi } from "@/lib/api";
import { prisma } from "@/lib/prisma";

export async function GET() {
  const { error } = await requireAdminApi({ adminOnly: true });
  if (error) return error;

  const users = await prisma.adminUser.findMany({
    where: { role: { in: ["admin", "staff"] } },
    orderBy: { createdAt: "asc" },
    select: {
      id: true,
      username: true,
      name: true,
      role: true,
      active: true,
      createdAt: true,
    },
  });
  return NextResponse.json({ users });
}

export async function POST(req: NextRequest) {
  const { error } = await requireAdminApi({ adminOnly: true });
  if (error) return error;

  const body = await req.json().catch(() => null);
  const username = String(body?.username || "").trim();
  const password = String(body?.password || "");
  const name = String(body?.name || "").trim() || "员工";
  const role = String(body?.role || "staff");

  if (!username || username.length > 64 || name.length > 60 || !password) {
    return jsonError("请填写账号和密码");
  }
  if (password.length < 12 || Buffer.byteLength(password) > 72) {
    return jsonError("密码至少 12 位，最多 72 字节");
  }
  if (!["admin", "staff"].includes(role)) {
    return jsonError("角色无效");
  }

  const exists = await prisma.adminUser.findUnique({ where: { username } });
  if (exists) return jsonError("账号已存在");

  const user = await prisma.adminUser.create({
    data: {
      username,
      name,
      role,
      passwordHash: await bcrypt.hash(password, 12),
      active: true,
    },
    select: {
      id: true,
      username: true,
      name: true,
      role: true,
      active: true,
      createdAt: true,
    },
  });

  return NextResponse.json({ user }, { status: 201 });
}
