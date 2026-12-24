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

  const existing = await prisma.purchaseOrder.findUnique({ where: { id } });

  return respondMutation(
    user!,
    {
      entity: "purchase",
      action: "update",
      targetId: id,
      summary: `修改采购单：${existing?.orderNo || id}`,
      payload: body,
    },
    "purchase",
  );
}

export async function DELETE(_req: NextRequest, { params }: Params) {
  const { error, user } = await requireAdminApi();
  if (error) return error;
  const { id } = await params;

  const existing = await prisma.purchaseOrder.findUnique({ where: { id } });
  if (!existing) return jsonError("采购单不存在", 404);

  return respondMutation(
    user!,
    {
      entity: "purchase",
      action: "delete",
      targetId: id,
      summary: `删除采购单：${existing.orderNo}`,
      payload: {},
    },
    "ok",
  );
}
