import { NextRequest } from "next/server";
import { jsonError, requireAdminApi } from "@/lib/api";
import { respondMutation } from "@/lib/mutation-response";
import { prisma } from "@/lib/prisma";

export async function GET() {
  const { error } = await requireAdminApi();
  if (error) return error;
  const partners = await prisma.partner.findMany({
    orderBy: [{ sortOrder: "asc" }, { createdAt: "desc" }],
  });
  return Response.json({ partners });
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
      entity: "partner",
      action: "create",
      summary: `新增合作品牌：${String(body.nameCn || body.name || "")}`,
      payload: body,
    },
    "partner",
  );
}
