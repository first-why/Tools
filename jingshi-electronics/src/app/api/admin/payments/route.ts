import { NextRequest } from "next/server";
import { jsonError, requireAdminApi } from "@/lib/api";
import { respondMutation } from "@/lib/mutation-response";

export async function POST(req: NextRequest) {
  const { error, user } = await requireAdminApi();
  if (error) return error;

  const body = (await req.json().catch(() => null)) as Record<
    string,
    unknown
  > | null;
  if (!body) return jsonError("无效请求");

  const refType = String(body.refType || "");
  const refId = String(body.refId || "");
  const amount = String(body.amount || "");

  return respondMutation(
    user!,
    {
      entity: "payment",
      action: "create",
      summary: `登记${body.type === "pay" ? "付款" : "收款"}：${refType} ${refId} ¥${amount}`,
      payload: body,
    },
    "payment",
  );
}
