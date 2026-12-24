import type { Prisma } from "@prisma/client";
import type { AuthUser } from "@/lib/api";
import { prisma } from "@/lib/prisma";
import { writeAuditLog } from "@/lib/audit-log";
import * as catalog from "@/lib/services/operations";
import * as orders from "@/lib/services/orders";
import * as customers from "@/lib/services/customer-ops";
import { BusinessError, moveInventory } from "@/lib/services/stock";

export type MutationContext = {
  entity: string;
  action: "create" | "update" | "delete" | "convert";
  targetId?: string;
  summary: string;
  payload: Record<string, unknown>;
};

type Tx = Prisma.TransactionClient;
type Operator = Pick<AuthUser, "id" | "username" | "name" | "role">;

async function execute(tx: Tx, ctx: MutationContext, operator: string) {
  const { entity, action, targetId: id = "", payload: body } = ctx;
  if (action !== "create" && entity !== "inventory" && !id)
    throw new BusinessError("请指定操作目标");
  switch (entity + ":" + action) {
    case "product:create":
      return catalog.createProduct(tx, body);
    case "product:update":
      return catalog.updateProduct(tx, id, body);
    case "product:delete":
      return catalog.deleteProduct(tx, id);
    case "inventory:update":
      return moveInventory(tx, body, operator);
    case "production:create":
      return catalog.createProduction(tx, body);
    case "production:update":
      return catalog.updateProduction(tx, id, body);
    case "production:delete":
      return catalog.deleteProduction(tx, id);
    case "partner:create":
      return catalog.createPartner(tx, body);
    case "partner:update":
      return catalog.updatePartner(tx, id, body);
    case "partner:delete":
      return catalog.deletePartner(tx, id);
    case "inquiry:update":
      return catalog.updateInquiry(tx, id, body);
    case "inquiry:delete":
      return catalog.deleteInquiry(tx, id);
    case "inquiry:convert":
      return customers.convertInquiryToOrder(tx, id);
    case "customer:create":
      return customers.createCustomer(tx, body);
    case "customer:update":
      return customers.updateCustomer(tx, id, body);
    case "customer:delete":
      return customers.deleteCustomer(tx, id);
    case "order:create":
      return orders.createSalesOrder(tx, body, operator);
    case "order:update":
      return orders.updateSalesOrder(tx, id, body, operator);
    case "order:delete":
      return orders.deleteSalesOrder(tx, id);
    case "purchase:create":
      return orders.createPurchaseOrder(tx, body, operator);
    case "purchase:update":
      return orders.updatePurchaseOrder(tx, id, body, operator);
    case "purchase:delete":
      return orders.deletePurchaseOrder(tx, id);
    case "payment:create":
      return orders.recordPayment(tx, body, operator);
    default:
      throw new BusinessError("不支持的操作");
  }
}

export async function submitOrExecute(user: Operator, ctx: MutationContext) {
  if (
    !ctx.payload ||
    typeof ctx.payload !== "object" ||
    Array.isArray(ctx.payload)
  )
    throw new BusinessError("无效的表单数据");
  if (user.role === "admin") {
    return prisma.$transaction(async (tx) => {
      const result = await execute(tx, ctx, user.username);
      await writeAuditLog(user, ctx, tx);
      return { direct: true as const, result: result ?? { ok: true } };
    });
  }
  if (user.role !== "staff") throw new BusinessError("仅限内部账号操作");
  const approval = await prisma.approvalRequest.create({
    data: {
      entity: ctx.entity,
      action: ctx.action,
      targetId: ctx.targetId || null,
      payloadJson: JSON.stringify(ctx.payload),
      summary: ctx.summary,
      submitterId: user.id,
      status: "pending",
    },
    include: { submitter: { select: { username: true, name: true } } },
  });
  return { direct: false as const, approval };
}

export async function reviewApproval(
  user: Operator,
  id: string,
  decision: string,
  comment: string,
) {
  if (user.role !== "admin") throw new BusinessError("仅管理员可审批");
  if (!["approve", "reject"].includes(decision))
    throw new BusinessError("请选择通过或驳回");
  if (decision === "reject" && !comment.trim())
    throw new BusinessError("驳回时请填写审批意见");
  const approved = decision === "approve";
  return prisma.$transaction(async (tx) => {
    // Claim the pending row before doing any work. A failed operation rolls
    // this update back together with its order, inventory and audit record.
    const claimed = await tx.approvalRequest.updateMany({
      where: { id, status: "pending" },
      data: {
        status: approved ? "approved" : "rejected",
        reviewerId: user.id,
        reviewComment: comment.trim() || "已通过",
        reviewedAt: new Date(),
      },
    });
    if (claimed.count !== 1)
      throw new BusinessError("申请不存在或已经处理，请刷新列表");
    const approval = await tx.approvalRequest.findUniqueOrThrow({
      where: { id },
      include: {
        submitter: { select: { username: true, name: true } },
        reviewer: { select: { username: true, name: true } },
      },
    });
    if (approved) {
      await execute(
        tx,
        {
          entity: approval.entity,
          action: approval.action as MutationContext["action"],
          targetId: approval.targetId || undefined,
          payload: JSON.parse(approval.payloadJson),
          summary: approval.summary,
        },
        user.username,
      );
    }
    await writeAuditLog(
      user,
      {
        action: approved ? approval.action : "reject",
        entity: approval.entity,
        targetId: approval.targetId,
        summary: (approved ? "审批通过 · " : "审批驳回 · ") + approval.summary,
      },
      tx,
    );
    return approval;
  });
}
