import { NextRequest } from "next/server";
import { jsonError, requireAdminApi } from "@/lib/api";
import { respondMutation } from "@/lib/mutation-response";
import { prisma } from "@/lib/prisma";

type Params = { params: Promise<{ id: string }> };

export async function PUT(req: NextRequest, { params }: Params) {
  const { error, user } = await requireAdminApi();
  if (error) return error;
  const { id } = await params;
  const body = (await req.json().catch(() => null)) as Record<
    string,
    unknown
  > | null;
  if (!body) return jsonError("无效请求");

  const existing = await prisma.inquiry.findUnique({ where: { id } });

  return respondMutation(
    user!,
    {
      entity: "inquiry",
      action: "update",
      targetId: id,
      summary: `更新询价：${existing?.name || id}${body.status ? ` → 状态 ${String(body.status)}` : ""}`,
      payload: body,
    },
    "inquiry",
  );
}

export async function DELETE(_req: NextRequest, { params }: Params) {
  const { error, user } = await requireAdminApi();
  if (error) return error;
  const { id } = await params;

  const existing = await prisma.inquiry.findUnique({ where: { id } });
  if (!existing) return jsonError("询价不存在", 404);

  return respondMutation(
    user!,
    {
      entity: "inquiry",
      action: "delete",
      targetId: id,
      summary: `删除询价：${existing.name} / ${existing.phone}`,
      payload: {},
    },
    "ok",
  );
}
