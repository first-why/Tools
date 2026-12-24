import { NextRequest, NextResponse } from "next/server";
import { jsonError, requireAdminApi } from "@/lib/api";
import { respondMutation } from "@/lib/mutation-response";
import { prisma } from "@/lib/prisma";

type Params = { params: Promise<{ id: string }> };

export async function GET(_req: NextRequest, { params }: Params) {
  const { error } = await requireAdminApi();
  if (error) return error;
  const { id } = await params;

  const product = await prisma.product.findUnique({
    where: { id },
    include: {
      inventory: true,
      productions: { orderBy: { createdAt: "desc" }, take: 10 },
    },
  });
  if (!product) return jsonError("产品不存在", 404);
  return NextResponse.json({ product });
}

export async function PUT(req: NextRequest, { params }: Params) {
  const { error, user } = await requireAdminApi();
  if (error) return error;
  const { id } = await params;
  const body = (await req.json().catch(() => null)) as Record<
    string,
    unknown
  > | null;
  if (!body) return jsonError("无效请求");

  return respondMutation(
    user!,
    {
      entity: "product",
      action: "update",
      targetId: id,
      summary: `修改产品：${String(body.name || "")}（${String(body.model || "")}）`,
      payload: body,
    },
    "product",
  );
}

export async function DELETE(_req: NextRequest, { params }: Params) {
  const { error, user } = await requireAdminApi();
  if (error) return error;
  const { id } = await params;

  const product = await prisma.product.findUnique({ where: { id } });
  if (!product) return jsonError("产品不存在", 404);

  return respondMutation(
    user!,
    {
      entity: "product",
      action: "delete",
      targetId: id,
      summary: `删除产品：${product.name}（${product.model}）`,
      payload: {},
    },
    "ok",
  );
}
