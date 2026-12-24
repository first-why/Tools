import type { Prisma } from "@prisma/client";

export class BusinessError extends Error {}

export function publicError(error: unknown) {
  if (error instanceof BusinessError) return error.message;
  const code = (error as { code?: string })?.code;
  if (code === "P2002") return "编号或名称已存在，请检查是否重复提交";
  if (code === "P2025") return "记录已变更或不存在，请刷新后再试";
  if (code === "P2003") return "关联记录不可用，请刷新后再试";
  if (code === "P2034" || code === "P1008" || code === "P2028")
    return "数据正在更新，请刷新后再试";
  return "操作失败，请检查输入或稍后重试";
}

export function units(value: unknown, allowZero = false) {
  if (
    !["string", "number"].includes(typeof value) ||
    !String(value).trim() ||
    !Number.isSafeInteger(Number(value)) ||
    Number(value) > 2147483647 ||
    Number(value) < (allowZero ? 0 : 1)
  ) {
    throw new BusinessError(
      allowZero
        ? "数量必须为非负整数，最多 2147483647"
        : "数量必须为正整数，最多 2147483647",
    );
  }
  return Number(value);
}

export async function moveInventory(
  tx: Prisma.TransactionClient,
  body: Record<string, unknown>,
  operator: string,
  reference?: { refType: "sales_order" | "purchase_order"; refId: string },
) {
  const productId = String(body.productId || "");
  const type = String(body.type || "");
  const reason =
    String(body.reason || "")
      .trim()
      .slice(0, 500) || null;
  if (!productId || !["in", "out", "adjust"].includes(type))
    throw new BusinessError("请选择产品和库存操作");
  const quantity = units(body.quantity, type === "adjust");
  const inventory = await tx.inventory.findUnique({ where: { productId } });
  if (!inventory) throw new BusinessError("库存记录不存在");
  const beforeQty = inventory.quantity;
  const afterQty =
    type === "in"
      ? beforeQty + quantity
      : type === "out"
        ? beforeQty - quantity
        : quantity;
  if (afterQty < 0) throw new BusinessError("库存不足，无法出库");
  units(afterQty, true);
  const updated = await tx.inventory.update({
    where: { productId, quantity: beforeQty },
    data: { quantity: afterQty },
    include: { product: { select: { id: true, name: true, model: true } } },
  });
  await tx.stockMove.create({
    data: {
      productId,
      type,
      quantity,
      reason,
      operator,
      beforeQty,
      afterQty,
      ...reference,
    },
  });
  return updated;
}

export function isShipped(status: string) {
  return status === "shipped" || status === "completed";
}

type Order = {
  id: string;
  productId: string | null;
  orderNo: string;
  quantity: number;
  status: string;
  amount: number | null;
  paidAmount: number;
};

export async function postStock(
  tx: Prisma.TransactionClient,
  current: Order,
  previous: Order | null,
  refType: "sales_order" | "purchase_order",
  operator: string,
) {
  const sale = refType === "sales_order";
  const posted = (order: Order) =>
    sale ? isShipped(order.status) : order.status === "received";
  if (previous && posted(previous)) {
    if (
      !posted(current) ||
      previous.productId !== current.productId ||
      previous.quantity !== current.quantity ||
      previous.orderNo !== current.orderNo
    ) {
      throw new BusinessError(
        "单据已经出入库，不能撤销或修改单号、关联产品、数量",
      );
    }
    return;
  }
  if (!posted(current)) return;
  if (!current.productId)
    throw new BusinessError("请先关联库存产品，再确认发货或入库");
  const reference = { refId: current.id, refType };
  if (
    await tx.stockMove.findFirst({ where: reference, select: { id: true } })
  ) {
    throw new BusinessError("单据已出入库，请核对库存流水");
  }
  await moveInventory(
    tx,
    {
      productId: current.productId,
      type: sale ? "out" : "in",
      quantity: current.quantity,
      reason: (sale ? "销售出库 " : "采购入库 ") + current.orderNo,
    },
    operator,
    reference,
  );
}

export function checkSettlement(order: Order) {
  if (
    order.paidAmount > 0 &&
    (order.status === "cancelled" || (order.amount ?? 0) < order.paidAmount)
  ) {
    throw new BusinessError(
      "已有收付款记录，不能取消或将金额改为低于已结算金额",
    );
  }
}

export function requireDeletable(order: Order | null) {
  if (!order) throw new BusinessError("单据不存在");
  if (
    isShipped(order.status) ||
    order.status === "received" ||
    order.paidAmount > 0
  ) {
    throw new BusinessError("单据已有出入库或收付款记录，不能直接删除");
  }
}
