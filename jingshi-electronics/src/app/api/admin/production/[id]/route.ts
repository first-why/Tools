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

  const existing = await prisma.productionOrder.findUnique({ where: { id } });

  return respondMutation(
    user!,
    {
      entity: "production",
      action: "update",
      targetId: id,
      summary: `修改生产单：${existing?.batchNo || id}`,
      payload: body,
    },
    "order",
  );
}

export async function DELETE(_req: NextRequest, { params }: Params) {
  const { error, user } = await requireAdminApi();
  if (error) return error;
  const { id } = await params;

  const existing = await prisma.productionOrder.findUnique({ where: { id } });
  if (!existing) return jsonError("生产单不存在", 404);

  return respondMutation(
    user!,
    {
      entity: "production",
      action: "delete",
      targetId: id,
      summary: `删除生产单：${existing.batchNo}`,
      payload: {},
    },
    "ok",
  );
}
