import type { AuthUser } from "@/lib/api";
import { jsonData, jsonError } from "@/lib/api";
import { submitOrExecute, type MutationContext } from "@/lib/approval-flow";
import { publicError } from "@/lib/services/stock";

export async function respondMutation(
  user: AuthUser,
  ctx: MutationContext,
  resultKey: string,
) {
  try {
    const outcome = await submitOrExecute(user, ctx);
    if (outcome.direct)
      return jsonData({ [resultKey]: outcome.result, direct: true });
    return jsonData(
      {
        pending: true,
        message: "已提交审批，等待管理员通过后生效",
        approval: outcome.approval,
      },
      { status: 202 },
    );
  } catch (error) {
    return jsonError(publicError(error));
  }
}
