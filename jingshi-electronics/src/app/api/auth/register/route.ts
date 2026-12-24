import { NextRequest } from "next/server";
import bcrypt from "bcryptjs";
import { applySessionCookie } from "@/lib/auth";
import { jsonData } from "@/lib/api";
import { prisma } from "@/lib/prisma";

const PHONE_RE = /^1\d{10}$/;

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);
  const name = String(body?.name || "").trim();
  const phone = String(body?.phone || "").trim();
  const password = String(body?.password || "");

  if (!name || name.length > 60 || !phone || !password) {
    return jsonData({ error: "请填写姓名、手机号和密码" }, { status: 400 });
  }
  if (!PHONE_RE.test(phone)) {
    return jsonData({ error: "请输入11位手机号" }, { status: 400 });
  }
  if (password.length < 8 || Buffer.byteLength(password) > 72) {
    return jsonData({ error: "密码至少 8 位，最多 72 字节" }, { status: 400 });
  }

  const exists = await prisma.adminUser.findFirst({
    where: { OR: [{ username: phone }, { phone }] },
  });
  if (exists) {
    return jsonData({ error: "该手机号已注册，请直接登录" }, { status: 400 });
  }

  const user = await prisma.adminUser.create({
    data: {
      username: phone,
      phone,
      name,
      role: "visitor",
      passwordHash: await bcrypt.hash(password, 10),
      active: true,
    },
    select: { id: true, username: true, name: true, role: true, phone: true },
  });

  const res = jsonData({ ok: true, user }, { status: 201 });
  return applySessionCookie(res, user.id, req);
}
