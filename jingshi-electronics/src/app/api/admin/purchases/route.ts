import { NextRequest } from "next/server";
import { jsonError, requireAdminApi } from "@/lib/api";
import { respondMutation } from "@/lib/mutation-response";
import { prisma } from "@/lib/prisma";

export async function GET(req: NextRequest) {
  const { error } = await requireAdminApi();
  if (error) return error;

  const status = req.nextUrl.searchParams.get("status");
  const orders = await prisma.purchaseOrder.findMany({
    where: status ? { status } : undefined,
    include: { product: true },
    orderBy: { createdAt: "desc" },
  });
  return Response.json({ purchases: orders });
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
      entity: "purchase",
      action: "create",
      summary: `新建采购单：${String(body.orderNo || "")} / ${String(body.supplierName || "")}`,
      payload: body,
    },
    "purchase",
  );
}
