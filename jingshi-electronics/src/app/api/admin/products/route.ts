import { NextRequest, NextResponse } from "next/server";
import { jsonError, requireAdminApi } from "@/lib/api";
import { respondMutation } from "@/lib/mutation-response";
import { prisma } from "@/lib/prisma";

export async function GET(req: NextRequest) {
  const { error } = await requireAdminApi();
  if (error) return error;

  const q = req.nextUrl.searchParams.get("q")?.trim() || "";
  const products = await prisma.product.findMany({
    where: q
      ? {
          OR: [
            { name: { contains: q } },
            { model: { contains: q } },
            { category: { contains: q } },
          ],
        }
      : undefined,
    include: { inventory: true },
    orderBy: [{ sortOrder: "asc" }, { updatedAt: "desc" }],
  });
  return NextResponse.json({ products });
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
      entity: "product",
      action: "create",
      summary: `新增产品：${String(body.name || "")}（${String(body.model || "")}）`,
      payload: body,
    },
    "product",
  );
}
