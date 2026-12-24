import { jsonError, requireAdminApi } from "@/lib/api";
import { respondMutation } from "@/lib/mutation-response";
import { prisma } from "@/lib/prisma";

type Params = { params: Promise<{ id: string }> };

export async function POST(_req: Request, { params }: Params) {
  const { error, user } = await requireAdminApi();
  if (error) return error;
  const { id } = await params;

  const inquiry = await prisma.inquiry.findUnique({ where: { id } });
  if (!inquiry) return jsonError("询价不存在", 404);

  return respondMutation(
    user!,
    {
      entity: "inquiry",
      action: "convert",
      targetId: id,
      summary: `询价转订单：${inquiry.name} / ${inquiry.phone}`,
      payload: { inquiryId: id },
    },
    "result",
  );
}
