import type { Prisma } from "@prisma/client";
import { INQUIRY_STATUS, PRODUCTION_STATUS, toJson } from "@/lib/utils";
import { BusinessError, units } from "./stock";

function websiteUrl(value: unknown) {
  if (!value) return null;
  try {
    const url = new URL(String(value));
    if (url.protocol === "https:" || url.protocol === "http:") return url.href;
  } catch {
    /* handled below */
  }
  throw new BusinessError("请输入有效的 http 或 https 网址");
}
const productionStatuses = new Set<string>(
  PRODUCTION_STATUS.map((s) => s.value),
);
const inquiryStatuses = new Set<string>(INQUIRY_STATUS.map((s) => s.value));
export async function createProduct(
  tx: Prisma.TransactionClient,
  body: Record<string, unknown>,
) {
  if (
    [body.name, body.model, body.category].some(
      (field) => typeof field !== "string" || !field.trim(),
    )
  ) {
    throw new BusinessError("请填写产品名称、型号、分类");
  }

  const exists = await tx.product.findUnique({
    where: { model: String(body.model).trim() },
  });
  if (exists) throw new BusinessError("该型号已存在");

  const quantity = units(body.quantity || 0, true);
  const safetyStock = units(body.safetyStock || 0, true);
  return tx.product.create({
    data: {
      name: String(body.name).trim(),
      model: String(body.model).trim(),
      category: String(body.category).trim(),
      packageType: body.packageType ? String(body.packageType).trim() : null,
      highlight: body.highlight ? String(body.highlight).trim() : null,
      description: body.description ? String(body.description).trim() : null,
      specsJson: toJson(body.specs || []),
      featuresJson: toJson(body.features || []),
      published: body.published !== false,
      sortOrder: Number(body.sortOrder || 0),
      stockMoves:
        quantity > 0
          ? {
              create: {
                type: "in",
                quantity,
                beforeQty: 0,
                afterQty: quantity,
                reason: "创建产品期初库存",
              },
            }
          : undefined,
      inventory: {
        create: {
          quantity,
          safetyStock,
          warehouse: String(body.warehouse || "塘厦仓"),
          location: body.location ? String(body.location) : null,
        },
      },
    },
    include: { inventory: true },
  });
}

function textChange(value: unknown) {
  return value === undefined ? undefined : String(value ?? "").trim() || null;
}

export async function updateProduct(
  tx: Prisma.TransactionClient,
  id: string,
  body: Record<string, unknown>,
) {
  const name = textChange(body.name),
    model = textChange(body.model),
    category = textChange(body.category);
  if (name === null || model === null || category === null)
    throw new BusinessError("名称、型号和分类不能为空");
  const safetyStock =
    body.safetyStock === undefined ? undefined : units(body.safetyStock, true);
  const warehouse = textChange(body.warehouse) ?? undefined;
  const location = textChange(body.location);
  return tx.product.update({
    where: { id },
    data: {
      name,
      model,
      category,
      packageType: textChange(body.packageType),
      highlight: textChange(body.highlight),
      description: textChange(body.description),
      specsJson:
        body.specs === undefined ? undefined : toJson(body.specs || []),
      featuresJson:
        body.features === undefined ? undefined : toJson(body.features || []),
      published:
        typeof body.published === "boolean" ? body.published : undefined,
      sortOrder:
        body.sortOrder === undefined ? undefined : Number(body.sortOrder),
      inventory: {
        upsert: {
          create: {
            quantity: units(body.quantity ?? 0, true),
            safetyStock,
            warehouse,
            location,
          },
          update: { safetyStock, warehouse, location },
        },
      },
    },
    include: { inventory: true },
  });
}

export async function deleteProduct(tx: Prisma.TransactionClient, id: string) {
  const item = await tx.product.findUnique({
    where: { id },
    select: {
      inventory: { select: { quantity: true } },
      _count: {
        select: {
          stockMoves: true,
          salesOrders: true,
          purchaseOrders: true,
          productions: true,
        },
      },
    },
  });
  if (
    item &&
    (item.inventory?.quantity || Object.values(item._count).some(Boolean))
  )
    throw new BusinessError("该产品仍有库存或业务记录，请使用下架保留历史");
  await tx.product.delete({ where: { id } });
}

function parseProduction(body: Record<string, unknown>) {
  const quantity = Number(body.quantity);
  const completed = Number(body.completed ?? 0);
  const status = String(body.status || "planned");

  if (!Number.isInteger(quantity) || quantity <= 0) {
    throw new BusinessError("计划数量必须大于 0");
  }
  if (!Number.isInteger(completed) || completed < 0 || completed > quantity) {
    throw new BusinessError("完成数量需在 0 到计划数量之间");
  }
  if (!productionStatuses.has(status)) {
    throw new BusinessError("无效的生产状态");
  }
  return { quantity, completed, status };
}

export async function createProduction(
  tx: Prisma.TransactionClient,
  body: Record<string, unknown>,
) {
  if (!body.batchNo || !body.productName || !body.quantity) {
    throw new BusinessError("请填写批次号、产品名称、计划数量");
  }
  const parsed = parseProduction(body);

  return tx.productionOrder.create({
    data: {
      batchNo: String(body.batchNo).trim(),
      productId: body.productId ? String(body.productId) : null,
      productName: String(body.productName).trim(),
      model: body.model ? String(body.model).trim() : null,
      quantity: parsed.quantity,
      completed: parsed.completed,
      status: parsed.status,
      startDate: body.startDate ? new Date(String(body.startDate)) : null,
      dueDate: body.dueDate ? new Date(String(body.dueDate)) : null,
      remark: body.remark ? String(body.remark) : null,
    },
  });
}

export async function updateProduction(
  tx: Prisma.TransactionClient,
  id: string,
  body: Record<string, unknown>,
) {
  const existing = await tx.productionOrder.findUnique({ where: { id } });
  if (!existing) throw new BusinessError("生产单不存在");

  const quantity =
    body.quantity !== undefined ? Number(body.quantity) : existing.quantity;
  const completed =
    body.completed !== undefined ? Number(body.completed) : existing.completed;
  const status = body.status ? String(body.status) : existing.status;

  if (!Number.isInteger(quantity) || quantity <= 0) {
    throw new BusinessError("计划数量必须大于 0");
  }
  if (!Number.isInteger(completed) || completed < 0 || completed > quantity) {
    throw new BusinessError("完成数量需在 0 到计划数量之间");
  }
  if (!productionStatuses.has(status)) {
    throw new BusinessError("无效的生产状态");
  }

  return tx.productionOrder.update({
    where: { id },
    data: {
      batchNo: body.batchNo ? String(body.batchNo).trim() : undefined,
      productId:
        body.productId === undefined
          ? undefined
          : String(body.productId || "") || null,
      productName: body.productName
        ? String(body.productName).trim()
        : undefined,
      model:
        body.model !== undefined ? String(body.model || "") || null : undefined,
      quantity,
      completed,
      status,
      startDate:
        body.startDate !== undefined
          ? body.startDate
            ? new Date(String(body.startDate))
            : null
          : undefined,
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
  });
}

export async function deleteProduction(
  tx: Prisma.TransactionClient,
  id: string,
) {
  await tx.productionOrder.delete({ where: { id } });
}

export async function createPartner(
  tx: Prisma.TransactionClient,
  body: Record<string, unknown>,
) {
  if (!body.name || !body.nameCn) throw new BusinessError("请填写品牌名称");

  return tx.partner.create({
    data: {
      name: String(body.name).trim(),
      nameCn: String(body.nameCn).trim(),
      website: websiteUrl(body.website),
      remark: body.remark ? String(body.remark) : null,
      published: body.published !== false,
      sortOrder: Number(body.sortOrder || 0),
    },
  });
}

export async function updatePartner(
  tx: Prisma.TransactionClient,
  id: string,
  body: Record<string, unknown>,
) {
  return tx.partner.update({
    where: { id },
    data: {
      name: body.name ? String(body.name).trim() : undefined,
      nameCn: body.nameCn ? String(body.nameCn).trim() : undefined,
      website:
        body.website !== undefined ? websiteUrl(body.website) : undefined,
      remark:
        body.remark !== undefined
          ? String(body.remark || "") || null
          : undefined,
      published:
        body.published !== undefined ? Boolean(body.published) : undefined,
      sortOrder:
        body.sortOrder !== undefined ? Number(body.sortOrder) : undefined,
    },
  });
}

export async function deletePartner(tx: Prisma.TransactionClient, id: string) {
  await tx.partner.delete({ where: { id } });
}

export async function updateInquiry(
  tx: Prisma.TransactionClient,
  id: string,
  body: Record<string, unknown>,
) {
  if (body.status && !inquiryStatuses.has(String(body.status))) {
    throw new BusinessError("无效的询价状态");
  }

  return tx.inquiry.update({
    where: { id },
    data: {
      status: body.status ? String(body.status) : undefined,
      remark:
        body.remark !== undefined
          ? String(body.remark || "").slice(0, 500) || null
          : undefined,
    },
  });
}

export async function deleteInquiry(tx: Prisma.TransactionClient, id: string) {
  await tx.inquiry.delete({ where: { id } });
}
