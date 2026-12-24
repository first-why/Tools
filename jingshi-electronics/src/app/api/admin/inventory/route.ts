import { NextRequest } from "next/server";
import { jsonError, requireAdminApi } from "@/lib/api";
import { respondMutation } from "@/lib/mutation-response";
import { prisma } from "@/lib/prisma";

export async function GET() {
  const { error } = await requireAdminApi();
  if (error) return error;

  const [items, moves] = await Promise.all([
    prisma.inventory.findMany({
      include: { product: true },
      orderBy: { updatedAt: "desc" },
    }),
    prisma.stockMove.findMany({
      include: { product: { select: { name: true, model: true } } },
      orderBy: { createdAt: "desc" },
      take: 20,
    }),
  ]);
  return Response.json({ items, moves });
}

export async function POST(req: NextRequest) {
  const { error, user } = await requireAdminApi();
  if (error) return error;

  const body = (await req.json().catch(() => null)) as Record<
    string,
    unknown
  > | null;
  if (!body) return jsonError("无效请求");

  const typeLabel =
    body.type === "in" ? "入库" : body.type === "out" ? "出库" : "盘点调整";

  return respondMutation(
    user!,
    {
      entity: "inventory",
      action: "update",
      summary: `${typeLabel}：产品 ID ${String(body.productId || "")}，数量 ${String(body.quantity ?? "")}`,
      payload: body,
    },
    "inventory",
  );
}
