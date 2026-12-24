import { NextRequest } from "next/server";
import { jsonError, requireAdminApi } from "@/lib/api";
import { respondMutation } from "@/lib/mutation-response";
import { prisma } from "@/lib/prisma";

export async function GET() {
  const { error } = await requireAdminApi();
  if (error) return error;

  const orders = await prisma.productionOrder.findMany({
    include: { product: true },
    orderBy: { createdAt: "desc" },
  });
  return Response.json({ orders });
}

export async function POST(req: NextRequest) {
  const { error, user } = await requireAdminApi();
  if (error) return error;

  const body = (await req.json().catch(() => null)) as Record<
    string,
    unknown
  > | null;
  if (!body) return jsonError("无效请求");

  return respondMutation(
    user!,
    {
      entity: "production",
      action: "create",
      summary: `新建生产单：${String(body.batchNo || "")} / ${String(body.productName || "")}`,
      payload: body,
    },
    "order",
  );
}
