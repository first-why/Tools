import type { NextRequest } from "next/server";
import bcrypt from "bcryptjs";
import { jsonData, jsonError, requireAdminApi } from "@/lib/api";
import { prisma } from "@/lib/prisma";
import { isInternalRole } from "@/lib/roles";
import { writeAuditLog } from "@/lib/audit-log";
import { BusinessError, publicError } from "@/lib/services/stock";

type Params = { params: Promise<{ id: string }> };

async function update(
  { params }: Params,
  body: Record<string, unknown> | null,
) {
  const { error, user: current } = await requireAdminApi({ adminOnly: true });
  if (error) return error;
  const { id } = await params;
  if (!body || typeof body !== "object" || Array.isArray(body))
    return jsonError("无效请求");
  const password = body.password;
  const role = body.role;
  const active = body.active;
  const name = body.name === undefined ? undefined : String(body.name).trim();
  if (role !== undefined && (typeof role !== "string" || !isInternalRole(role)))
    return jsonError("角色无效");
  if (active !== undefined && typeof active !== "boolean")
    return jsonError("状态无效");
  if (name !== undefined && (!name || name.length > 60))
    return jsonError("姓名需要 1 到 60 个字符");
  if (
    password !== undefined &&
    (typeof password !== "string" ||
      password.length < 12 ||
      Buffer.byteLength(password) > 72)
  )
    return jsonError("密码至少 12 位，最多 72 字节");
  if (current.id === id && (active === false || role === "staff"))
    return jsonError("不能停用或降级当前登录账号");
  const passwordHash =
    typeof password === "string" ? await bcrypt.hash(password, 12) : undefined;
  try {
    const user = await prisma.$transaction(async (tx) => {
      const target = await tx.adminUser.findUnique({
        where: { id },
        select: { username: true, role: true, active: true },
      });
      if (!target || !isInternalRole(target.role))
        throw new BusinessError("员工账号不存在");
      const updated = await tx.adminUser.update({
        where: { id },
        data: { name, role, active, passwordHash },
        select: {
          id: true,
          username: true,
          name: true,
          role: true,
          active: true,
          createdAt: true,
        },
      });
      if (passwordHash || updated.role !== target.role || !updated.active) {
        await tx.session.deleteMany({ where: { userId: id } });
      }
      await writeAuditLog(
        current,
        {
          entity: "user",
          action: "update",
          targetId: id,
          summary:
            (passwordHash ? "重设账号密码 · " : "更新员工账号 · ") +
            target.username,
        },
        tx,
      );
      return updated;
    });
    return jsonData({
      user,
      ok: true,
      relogin: current.id === id && Boolean(passwordHash),
    });
  } catch (error) {
    return jsonError(publicError(error));
  }
}

export async function PUT(req: NextRequest, params: Params) {
  return update(params, await req.json().catch(() => null));
}

export async function DELETE(_req: NextRequest, params: Params) {
  return update(params, { active: false });
}
