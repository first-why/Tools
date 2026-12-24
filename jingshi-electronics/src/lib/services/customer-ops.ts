import type { Prisma } from "@prisma/client";
import { randomUUID } from "node:crypto";
import { BusinessError } from "./stock";
import { createSalesOrder } from "./orders";

export async function upsertCustomerByPhone(
  tx: Prisma.TransactionClient,
  input: {
    name: string;
    companyName?: string | null;
    phone: string;
    email?: string | null;
    remark?: string | null;
  },
) {
  const phone = input.phone.trim();
  if (!phone) throw new BusinessError("客户电话不能为空");

  const existing = await tx.customer.findFirst({ where: { phone } });
  // Public inquiry text must never overwrite a saved customer profile.
  if (existing) return existing;
  return tx.customer.create({
    data: {
      name: input.name.trim(),
      companyName: input.companyName?.trim() || null,
      phone,
      email: input.email?.trim() || null,
      remark: input.remark?.trim() || null,
    },
  });
}

export async function createCustomer(
  tx: Prisma.TransactionClient,
  body: Record<string, unknown>,
) {
  const name = String(body.name || "").trim();
  const phone = String(body.phone || "").trim();
  if (!name || !phone) throw new BusinessError("请填写客户姓名和电话");

  const dup = await tx.customer.findFirst({ where: { phone } });
  if (dup) throw new BusinessError("该电话已存在客户档案");

  return tx.customer.create({
    data: {
      name,
      phone,
      companyName: body.companyName
        ? String(body.companyName).trim() || null
        : null,
      email: body.email ? String(body.email).trim() || null : null,
      remark: body.remark ? String(body.remark).slice(0, 500) : null,
    },
  });
}

export async function updateCustomer(
  tx: Prisma.TransactionClient,
  id: string,
  body: Record<string, unknown>,
) {
  const existing = await tx.customer.findUnique({ where: { id } });
  if (!existing) throw new BusinessError("客户不存在");

  const phone = body.phone ? String(body.phone).trim() : existing.phone;
  if (!phone) throw new BusinessError("电话不能为空");

  if (phone !== existing.phone) {
    const dup = await tx.customer.findFirst({ where: { phone } });
    if (dup) throw new BusinessError("该电话已被其他客户使用");
  }

  return tx.customer.update({
    where: { id },
    data: {
      name: body.name ? String(body.name).trim() : undefined,
      phone,
      companyName:
        body.companyName !== undefined
          ? String(body.companyName || "").trim() || null
          : undefined,
      email:
        body.email !== undefined
          ? String(body.email || "").trim() || null
          : undefined,
      remark:
        body.remark !== undefined
          ? String(body.remark || "").slice(0, 500) || null
          : undefined,
    },
  });
}

export async function deleteCustomer(tx: Prisma.TransactionClient, id: string) {
  await tx.salesOrder.updateMany({
    where: { customerId: id },
    data: { customerId: null },
  });
  await tx.inquiry.updateMany({
    where: { customerId: id },
    data: { customerId: null },
  });
  await tx.customer.delete({ where: { id } });
}

export async function convertInquiryToOrder(
  tx: Prisma.TransactionClient,
  inquiryId: string,
) {
  const inquiry = await tx.inquiry.findUnique({ where: { id: inquiryId } });
  if (!inquiry) throw new BusinessError("询价不存在");

  if (inquiry.convertedOrderNo)
    throw new BusinessError("这条询价已转为订单 " + inquiry.convertedOrderNo);
  if (inquiry.status === "closed" || inquiry.status === "done")
    throw new BusinessError("该询价已经结束");
  const customer = await upsertCustomerByPhone(tx, {
    name: inquiry.name,
    companyName: inquiry.companyName,
    phone: inquiry.phone,
    email: inquiry.email,
  });

  let productId: string | null = null;
  let productName = inquiry.product || "待确认型号";
  let model: string | null = inquiry.product || null;

  if (inquiry.product) {
    const query = inquiry.product.trim();
    const matched = await tx.product.findUnique({ where: { model: query } });
    if (matched) {
      productId = matched.id;
      productName = matched.name;
      model = matched.model;
    }
  }

  const orderNo = `SO-${new Date().toISOString().slice(0, 10).replace(/-/g, "")}-${randomUUID().slice(0, 8).toUpperCase()}`;

  const order = await createSalesOrder(
    tx,
    {
      orderNo,
      customerId: customer.id,
      customerName: customer.name,
      companyName: customer.companyName,
      phone: customer.phone,
      productName,
      model,
      productId,
      quantity: 1,
      status: "pending",
      remark: `询价转单，请核对数量和单价。${inquiry.message.slice(0, 200)}`,
    },
    "系统",
  );

  await tx.inquiry.update({
    where: { id: inquiryId },
    data: {
      customerId: customer.id,
      status: "processing",
      convertedOrderNo: orderNo,
    },
  });

  return { order, customer, inquiryId };
}
