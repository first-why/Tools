import type { Prisma } from "@prisma/client";
import { calcPaymentStatus } from "@/lib/finance";
import { ORDER_STATUS, PURCHASE_STATUS } from "@/lib/utils";
import {
  BusinessError,
  isShipped,
  postStock,
  checkSettlement,
  requireDeletable,
  units,
} from "./stock";

type OrderInput = Record<string, unknown>;
type Amounts = {
  quantity: number;
  amount: number | null;
  unitPrice: number | null;
  status: string;
};

function price(value: unknown) {
  if (value === "" || value == null) return null;
  if (
    !["string", "number"].includes(typeof value) ||
    !String(value).trim() ||
    !Number.isFinite(Number(value)) ||
    Number(value) < 0 ||
    Number(value) > 1e12
  ) {
    throw new BusinessError("请填写非负且在有效范围内的金额");
  }
  return Number(value);
}

function money(value: unknown) {
  const parsed = price(value);
  if (parsed == null) return null;
  const cents = Math.round(parsed * 100);
  if (Math.abs(parsed - cents / 100) > 0.000001)
    throw new BusinessError("总额和收付款金额最多保留两位小数");
  return cents / 100;
}

function amounts(body: OrderInput, purchase: boolean, previous?: Amounts) {
  const quantity = units(
    body.quantity === undefined ? previous?.quantity : body.quantity,
  );
  const unitPrice =
    body.unitPrice === undefined
      ? (previous?.unitPrice ?? null)
      : price(body.unitPrice);
  const recalculate =
    !previous ||
    (unitPrice !== null &&
      (body.unitPrice !== undefined || body.quantity !== undefined));
  let amount =
    body.amount === undefined && !recalculate
      ? previous!.amount
      : money(body.amount);
  if (amount === null && unitPrice !== null) {
    amount = money(Math.round(unitPrice * quantity * 100) / 100);
  }
  const status = String(body.status ?? previous?.status ?? "pending");
  if (
    !(purchase ? PURCHASE_STATUS : ORDER_STATUS).some(
      (item) => item.value === status,
    )
  )
    throw new BusinessError("无效的单据状态");
  return { quantity, unitPrice, amount, status };
}
export async function createSalesOrder(
  tx: Prisma.TransactionClient,
  body: OrderInput,
  operator: string,
) {
  const orderNo = String(body.orderNo || "").trim();
  const customerName = String(body.customerName || "").trim();
  const phone = String(body.phone || "").trim();
  const productName = String(body.productName || "").trim();

  if (!orderNo || !customerName || !phone || !productName) {
    throw new BusinessError("请填写订单号、客户、电话和产品名称");
  }

  const exists = await tx.salesOrder.findUnique({ where: { orderNo } });
  if (exists) throw new BusinessError("该订单号已存在");

  const parsed = amounts(body, false);

  const created = await tx.salesOrder.create({
    data: {
      orderNo,
      customerId: body.customerId ? String(body.customerId) : null,
      customerName,
      companyName: body.companyName
        ? String(body.companyName).trim() || null
        : null,
      phone,
      productName,
      model: body.model ? String(body.model).trim() || null : null,
      productId: body.productId ? String(body.productId) : null,
      quantity: parsed.quantity,
      unitPrice: parsed.unitPrice,
      amount: parsed.amount,
      status: parsed.status,
      shippedAt: isShipped(parsed.status) ? new Date() : null,
      dueDate: body.dueDate ? new Date(String(body.dueDate)) : null,
      remark: body.remark ? String(body.remark).slice(0, 500) : null,
    },
    include: { product: true },
  });
  await postStock(tx, created, null, "sales_order", operator);
  return created;
}
export async function updateSalesOrder(
  tx: Prisma.TransactionClient,
  id: string,
  body: Record<string, unknown>,
  operator = "系统",
) {
  const existing = await tx.salesOrder.findUnique({ where: { id } });
  if (!existing) throw new BusinessError("订单不存在");

  const { quantity, unitPrice, amount, status } = amounts(
    body,
    false,
    existing,
  );
  const paymentStatus = calcPaymentStatus(amount, existing.paidAmount);

  const updated = await tx.salesOrder.update({
    where: { id },
    data: {
      orderNo: body.orderNo ? String(body.orderNo).trim() : undefined,
      customerId:
        body.customerId === undefined
          ? undefined
          : String(body.customerId || "") || null,
      customerName: body.customerName
        ? String(body.customerName).trim()
        : undefined,
      companyName:
        body.companyName !== undefined
          ? String(body.companyName || "").trim() || null
          : undefined,
      phone: body.phone ? String(body.phone).trim() : undefined,
      productName: body.productName
        ? String(body.productName).trim()
        : undefined,
      model:
        body.model !== undefined
          ? String(body.model || "").trim() || null
          : undefined,
      productId:
        body.productId === undefined
          ? undefined
          : String(body.productId || "") || null,
      quantity,
      unitPrice,
      amount,
      status,
      paymentStatus,
      shippedAt: isShipped(status) ? (existing.shippedAt ?? new Date()) : null,
      dueDate:
        body.dueDate !== undefined
          ? body.dueDate
            ? new Date(String(body.dueDate))
            : null
          : undefined,
      remark:
        body.remark !== undefined
          ? String(body.remark || "").slice(0, 500) || null
          : undefined,
    },
    include: { product: true },
  });
  checkSettlement(updated);
  await postStock(tx, updated, existing, "sales_order", operator);
  return updated;
}
export async function deleteSalesOrder(
  tx: Prisma.TransactionClient,
  id: string,
) {
  requireDeletable(await tx.salesOrder.findUnique({ where: { id } }));
  await tx.salesOrder.delete({ where: { id } });
}
export async function createPurchaseOrder(
  tx: Prisma.TransactionClient,
  body: OrderInput,
  operator: string,
) {
  const orderNo = String(body.orderNo || "").trim();
  const supplierName = String(body.supplierName || "").trim();
  const productName = String(body.productName || "").trim();
  const phone = body.phone ? String(body.phone).trim() : null;

  if (!orderNo || !supplierName || !productName) {
    throw new BusinessError("请填写采购单号、供应商和产品名称");
  }

  const exists = await tx.purchaseOrder.findUnique({ where: { orderNo } });
  if (exists) throw new BusinessError("采购单号已存在");

  const parsed = amounts(body, true);

  const created = await tx.purchaseOrder.create({
    data: {
      orderNo,
      supplierName,
      phone,
      productName,
      model: body.model ? String(body.model).trim() || null : null,
      productId: body.productId ? String(body.productId) : null,
      quantity: parsed.quantity,
      unitPrice: parsed.unitPrice,
      amount: parsed.amount,
      status: parsed.status,
      receivedAt: parsed.status === "received" ? new Date() : null,
      remark: body.remark ? String(body.remark).slice(0, 500) : null,
    },
    include: { product: true },
  });
  await postStock(tx, created, null, "purchase_order", operator);
  return created;
}
export async function updatePurchaseOrder(
  tx: Prisma.TransactionClient,
  id: string,
  body: Record<string, unknown>,
  operator = "系统",
) {
  const existing = await tx.purchaseOrder.findUnique({ where: { id } });
  if (!existing) throw new BusinessError("采购单不存在");

  const { quantity, unitPrice, amount, status } = amounts(body, true, existing);
  const paymentStatus = calcPaymentStatus(amount, existing.paidAmount);

  const updated = await tx.purchaseOrder.update({
    where: { id },
    data: {
      orderNo: body.orderNo ? String(body.orderNo).trim() : undefined,
      supplierName: body.supplierName
        ? String(body.supplierName).trim()
        : undefined,
      phone:
        body.phone !== undefined
          ? String(body.phone || "").trim() || null
          : undefined,
      productName: body.productName
        ? String(body.productName).trim()
        : undefined,
      model:
        body.model !== undefined
          ? String(body.model || "").trim() || null
          : undefined,
      productId:
        body.productId === undefined
          ? undefined
          : String(body.productId || "") || null,
      quantity,
      unitPrice,
      amount,
      status,
      paymentStatus,
      receivedAt:
        status === "received" ? (existing.receivedAt ?? new Date()) : null,
      remark:
        body.remark !== undefined
          ? String(body.remark || "").slice(0, 500) || null
          : undefined,
    },
    include: { product: true },
  });
  checkSettlement(updated);
  await postStock(tx, updated, existing, "purchase_order", operator);
  return updated;
}
export async function deletePurchaseOrder(
  tx: Prisma.TransactionClient,
  id: string,
) {
  requireDeletable(await tx.purchaseOrder.findUnique({ where: { id } }));
  await tx.purchaseOrder.delete({ where: { id } });
}

export async function recordPayment(
  tx: Prisma.TransactionClient,
  body: OrderInput,
  operator: string,
) {
  const type = String(body.type || "");
  const refType = String(body.refType || "");
  const refId = String(body.refId || "");
  const amount = money(body.amount);
  const paidAt = body.paidAt ? new Date(String(body.paidAt)) : new Date();
  const sale = refType === "sales_order";
  if (!(
    (sale && type === "receive") ||
    (refType === "purchase_order" && type === "pay")
  )) {
    throw new BusinessError("收付类型与关联单据不匹配");
  }
  if (!refId || !amount || Number.isNaN(paidAt.getTime()))
    throw new BusinessError("请检查单据、付款日期和金额");
  const order = sale
    ? await tx.salesOrder.findUnique({ where: { id: refId } })
    : await tx.purchaseOrder.findUnique({ where: { id: refId } });
  if (!order) throw new BusinessError("单据不存在");
  if (order.status === "cancelled")
    throw new BusinessError("已取消单据不可收付款");
  if (!sale && order.status !== "received")
    throw new BusinessError("仅已入库采购单可登记付款");
  if (order.amount === null) throw new BusinessError("请先填写单据总额");
  const paidAmount =
    (Math.round(order.paidAmount * 100) + Math.round(amount * 100)) / 100;
  if (paidAmount > order.amount)
    throw new BusinessError("收付款金额超过未结清余额");
  const paymentStatus = calcPaymentStatus(order.amount, paidAmount);
  await tx.paymentRecord.create({
    data: {
      type,
      refType,
      refId,
      orderNo: order.orderNo,
      partyName:
        "customerName" in order ? order.customerName : order.supplierName,
      amount,
      method: String(body.method || "").slice(0, 50) || null,
      remark: String(body.remark || "").slice(0, 500) || null,
      operator,
      paidAt,
    },
  });
  const change = {
    where: { id: refId, paidAmount: order.paidAmount },
    data: { paidAmount, paymentStatus },
  };
  if (sale) await tx.salesOrder.update(change);
  else await tx.purchaseOrder.update(change);
  return change.data;
}
