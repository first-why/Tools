import { prisma } from "@/lib/prisma";
import { unpaidAmount } from "@/lib/finance";

export function parsePeriod(searchParams: URLSearchParams) {
  const month = searchParams.get("month");
  if (month && /^\d{4}-(?:0[1-9]|1[0-2])$/.test(month)) {
    const [y, m] = month.split("-").map(Number);
    const start = new Date(y, m - 1, 1);
    const end = new Date(y, m, 0, 23, 59, 59, 999);
    return { start, end, label: `${y}年${m}月` };
  }

  const now = new Date();
  const start = new Date(now.getFullYear(), now.getMonth(), 1);
  const end = new Date(
    now.getFullYear(),
    now.getMonth() + 1,
    0,
    23,
    59,
    59,
    999,
  );
  return {
    start,
    end,
    label: `${now.getFullYear()}年${now.getMonth() + 1}月`,
  };
}

export async function buildPsiReport(start: Date, end: Date) {
  const [purchases, sales, inventoryRows, moves, payments] = await Promise.all([
    prisma.purchaseOrder.findMany({
      where: {
        status: "received",
        receivedAt: { gte: start, lte: end },
      },
    }),
    prisma.salesOrder.findMany({
      where: {
        status: { in: ["shipped", "completed"] },
        shippedAt: { gte: start, lte: end },
      },
    }),
    prisma.inventory.findMany({
      include: { product: { select: { id: true, name: true, model: true } } },
    }),
    prisma.stockMove.findMany({
      where: { createdAt: { gte: start, lte: end } },
      include: { product: { select: { id: true, name: true, model: true } } },
    }),
    prisma.paymentRecord.findMany({
      where: { paidAt: { gte: start, lte: end } },
      orderBy: { paidAt: "desc" },
    }),
  ]);

  const purchaseQty = purchases.reduce((s, p) => s + p.quantity, 0);
  const purchaseAmount = purchases.reduce((s, p) => s + (p.amount || 0), 0);
  const salesQty = sales.reduce((s, o) => s + o.quantity, 0);
  const salesAmount = sales.reduce((s, o) => s + (o.amount || 0), 0);
  const stockIn = moves
    .filter((m) => m.type === "in")
    .reduce((s, m) => s + m.quantity, 0);
  const stockOut = moves
    .filter((m) => m.type === "out")
    .reduce((s, m) => s + m.quantity, 0);
  const currentStock = inventoryRows.reduce((s, i) => s + i.quantity, 0);

  const productMap = new Map<
    string,
    {
      productId: string;
      name: string;
      model: string;
      purchaseQty: number;
      salesQty: number;
      stockIn: number;
      stockOut: number;
      currentStock: number;
    }
  >();

  for (const row of inventoryRows) {
    productMap.set(row.productId, {
      productId: row.productId,
      name: row.product.name,
      model: row.product.model,
      purchaseQty: 0,
      salesQty: 0,
      stockIn: 0,
      stockOut: 0,
      currentStock: row.quantity,
    });
  }

  for (const p of purchases) {
    if (!p.productId) continue;
    const row = productMap.get(p.productId) || {
      productId: p.productId,
      name: p.productName,
      model: p.model || "",
      purchaseQty: 0,
      salesQty: 0,
      stockIn: 0,
      stockOut: 0,
      currentStock: 0,
    };
    row.purchaseQty += p.quantity;
    productMap.set(p.productId, row);
  }

  for (const o of sales) {
    if (!o.productId) continue;
    const row = productMap.get(o.productId) || {
      productId: o.productId,
      name: o.productName,
      model: o.model || "",
      purchaseQty: 0,
      salesQty: 0,
      stockIn: 0,
      stockOut: 0,
      currentStock: 0,
    };
    row.salesQty += o.quantity;
    productMap.set(o.productId, row);
  }

  for (const m of moves) {
    const row = productMap.get(m.productId) || {
      productId: m.productId,
      name: m.product.name,
      model: m.product.model,
      purchaseQty: 0,
      salesQty: 0,
      stockIn: 0,
      stockOut: 0,
      currentStock: 0,
    };
    if (m.type === "in") row.stockIn += m.quantity;
    if (m.type === "out") row.stockOut += m.quantity;
    productMap.set(m.productId, row);
  }

  const products = [...productMap.values()].sort(
    (a, b) => b.stockIn + b.stockOut - (a.stockIn + a.stockOut),
  );

  return {
    summary: {
      purchaseQty,
      purchaseAmount,
      salesQty,
      salesAmount,
      stockIn,
      stockOut,
      currentStock,
      netStockChange: stockIn - stockOut,
    },
    products,
    payments: payments.slice(0, 20),
  };
}

export async function enrichPaymentRecords<
  T extends {
    refType: string;
    refId: string;
    orderNo?: string | null;
    partyName?: string | null;
  },
>(payments: T[]) {
  const missing = payments.filter((p) => !p.partyName || !p.orderNo);
  if (missing.length === 0) return payments;

  const salesIds = [
    ...new Set(
      missing.filter((p) => p.refType === "sales_order").map((p) => p.refId),
    ),
  ];
  const purchaseIds = [
    ...new Set(
      missing.filter((p) => p.refType === "purchase_order").map((p) => p.refId),
    ),
  ];

  const [sales, purchases] = await Promise.all([
    salesIds.length
      ? prisma.salesOrder.findMany({
          where: { id: { in: salesIds } },
          select: { id: true, orderNo: true, customerName: true },
        })
      : [],
    purchaseIds.length
      ? prisma.purchaseOrder.findMany({
          where: { id: { in: purchaseIds } },
          select: { id: true, orderNo: true, supplierName: true },
        })
      : [],
  ]);

  const salesMap = new Map(sales.map((o) => [o.id, o]));
  const purchaseMap = new Map(purchases.map((o) => [o.id, o]));

  return payments.map((p) => {
    if (p.partyName && p.orderNo) return p;
    if (p.refType === "sales_order") {
      const order = salesMap.get(p.refId);
      return {
        ...p,
        orderNo: p.orderNo || order?.orderNo || null,
        partyName: p.partyName || order?.customerName || null,
      };
    }
    const order = purchaseMap.get(p.refId);
    return {
      ...p,
      orderNo: p.orderNo || order?.orderNo || null,
      partyName: p.partyName || order?.supplierName || null,
    };
  });
}

export async function buildReconciliationSummary() {
  const [salesOrders, purchaseOrders, recentPaymentsRaw] = await Promise.all([
    prisma.salesOrder.findMany({
      where: { status: { not: "cancelled" } },
      orderBy: { createdAt: "desc" },
    }),
    prisma.purchaseOrder.findMany({
      where: { status: "received" },
      orderBy: { receivedAt: "desc" },
    }),
    prisma.paymentRecord.findMany({
      orderBy: { paidAt: "desc" },
      take: 30,
    }),
  ]);

  const receivableTotal = salesOrders.reduce((s, o) => s + (o.amount || 0), 0);
  const receivablePaid = salesOrders.reduce(
    (s, o) => s + (o.paidAmount || 0),
    0,
  );
  const payableTotal = purchaseOrders.reduce((s, p) => s + (p.amount || 0), 0);
  const payablePaid = purchaseOrders.reduce(
    (s, p) => s + (p.paidAmount || 0),
    0,
  );

  const salesWithBalance = salesOrders
    .map((o) => ({
      ...o,
      unpaid: unpaidAmount(o.amount, o.paidAmount),
    }))
    .filter((o) => o.unpaid > 0.001);

  const purchasesWithBalance = purchaseOrders
    .map((p) => ({
      ...p,
      unpaid: unpaidAmount(p.amount, p.paidAmount),
    }))
    .filter((p) => p.unpaid > 0.001);

  const recentPayments = await enrichPaymentRecords(recentPaymentsRaw);

  return {
    summary: {
      receivableTotal,
      receivablePaid,
      receivableUnpaid: Math.max(0, receivableTotal - receivablePaid),
      payableTotal,
      payablePaid,
      payableUnpaid: Math.max(0, payableTotal - payablePaid),
    },
    salesWithBalance,
    purchasesWithBalance,
    recentPayments,
  };
}
