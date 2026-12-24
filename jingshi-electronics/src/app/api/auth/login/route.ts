import { NextRequest } from "next/server";
import bcrypt from "bcryptjs";
import { applySessionCookie, expireSessionCookie } from "@/lib/auth";
import { jsonData } from "@/lib/api";
import { prisma } from "@/lib/prisma";

async function findUser(username: string) {
  return prisma.adminUser.findFirst({
    where: {
      OR: [
        { username },
        { username: username.toUpperCase() },
        { username: username.toLowerCase() },
        { phone: username },
      ],
    },
  });
}

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);
  const username = String(body?.username || "").trim();
  const password = String(body?.password || "");

  if (
    !username ||
    username.length > 64 ||
    !password ||
    Buffer.byteLength(password) > 72
  ) {
    return jsonData({ error: "请输入账号和密码" }, { status: 400 });
  }

  const user = await findUser(username);
  if (!user || !user.active) {
    return jsonData({ error: "账号或密码错误" }, { status: 401 });
  }

  const passwordOk = await bcrypt.compare(password, user.passwordHash);
  if (!passwordOk) {
    return jsonData({ error: "账号或密码错误" }, { status: 401 });
  }

  const res = jsonData({
    ok: true,
    user: {
      username: user.username,
      name: user.name,
      role: user.role,
    },
  });
  return applySessionCookie(res, user.id, req);
}

export async function DELETE(req: NextRequest) {
  return expireSessionCookie(jsonData({ ok: true }), req);
}
