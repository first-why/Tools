import { NextRequest } from "next/server";
import { jsonError, requireAdminApi } from "@/lib/api";
import { respondMutation } from "@/lib/mutation-response";
import { prisma } from "@/lib/prisma";

export async function GET(req: NextRequest) {
  const { error } = await requireAdminApi();
  if (error) return error;

  const q = req.nextUrl.searchParams.get("q")?.trim();
  const customers = await prisma.customer.findMany({
    where: q
      ? {
          OR: [
            { name: { contains: q } },
            { phone: { contains: q } },
            { companyName: { contains: q } },
          ],
        }
      : undefined,
    orderBy: { updatedAt: "desc" },
    include: {
      _count: { select: { salesOrders: true, inquiries: true } },
    },
  });
  return Response.json({ customers });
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
      entity: "customer",
      action: "create",
      summary: `新增客户：${String(body.name || "")} / ${String(body.phone || "")}`,
      payload: body,
    },
    "customer",
  );
}
