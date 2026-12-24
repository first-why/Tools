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

  const existing = await prisma.salesOrder.findUnique({ where: { id } });

  return respondMutation(
    user!,
    {
      entity: "order",
      action: "update",
      targetId: id,
      summary: `修改客户订单：${existing?.orderNo || id}`,
      payload: body,
    },
    "order",
  );
}

export async function DELETE(_req: NextRequest, { params }: Params) {
  const { error, user } = await requireAdminApi();
  if (error) return error;
  const { id } = await params;

  const existing = await prisma.salesOrder.findUnique({ where: { id } });
  if (!existing) return jsonError("订单不存在", 404);

  return respondMutation(
    user!,
    {
      entity: "order",
      action: "delete",
      targetId: id,
      summary: `删除客户订单：${existing.orderNo}`,
      payload: {},
    },
    "ok",
  );
}
