import { NextResponse } from "next/server";
import { requireAdminApi } from "@/lib/api";
import {
  buildTopProducts,
  buildTrendSeries,
  lastNDayKeys,
} from "@/lib/dashboard-charts";
import { unpaidAmount } from "@/lib/finance";
import { prisma } from "@/lib/prisma";

const TREND_DAYS = 30;

export async function GET() {
  const { error, user } = await requireAdminApi();
  if (error) return error;

  const since = new Date();
  since.setHours(0, 0, 0, 0);
  since.setDate(since.getDate() - (TREND_DAYS - 1));

  const [
    productCount,
    lowStock,
    productionActive,
    inquiryNew,
    orderPending,
    inventorySum,
    pendingApprovals,
    recentInquiries,
    recentOrders,
    trendOrders,
    trendMoves,
    salesForFinance,
    purchasesForFinance,
  ] = await Promise.all([
    prisma.product.count(),
    prisma.inventory.findMany({
      where: { quantity: { lte: prisma.inventory.fields.safetyStock } },
      select: {
        quantity: true,
        safetyStock: true,
        product: { select: { model: true, name: true } },
      },
      orderBy: { quantity: "asc" },
    }),
    prisma.productionOrder.count({
      where: { status: { in: ["planned", "in_progress"] } },
    }),
    prisma.inquiry.count({ where: { status: "new" } }),
    prisma.salesOrder.count({ where: { status: "pending" } }),
    prisma.inventory.aggregate({ _sum: { quantity: true } }),
    user!.role === "admin"
      ? prisma.approvalRequest.count({ where: { status: "pending" } })
      : prisma.approvalRequest.count({
          where: { status: "pending", submitterId: user!.id },
        }),
    prisma.inquiry.findMany({
      where: { status: { in: ["new", "processing"] } },
      orderBy: { createdAt: "desc" },
      take: 5,
      select: {
        id: true,
        name: true,
        phone: true,
        product: true,
        status: true,
        createdAt: true,
      },
    }),
    prisma.salesOrder.findMany({
      where: { status: { in: ["pending", "confirmed"] } },
      orderBy: { createdAt: "desc" },
      take: 5,
      select: {
        id: true,
        orderNo: true,
        customerName: true,
        productName: true,
        status: true,
        createdAt: true,
      },
    }),
    prisma.salesOrder.findMany({
      where: { createdAt: { gte: since }, status: { not: "cancelled" } },
      select: { createdAt: true, quantity: true },
    }),
    prisma.stockMove.findMany({
      where: { createdAt: { gte: since } },
      select: {
        createdAt: true,
        type: true,
        quantity: true,
        product: { select: { name: true, model: true } },
      },
    }),
    prisma.salesOrder.findMany({
      where: { status: { not: "cancelled" } },
      select: { amount: true, paidAmount: true },
    }),
    prisma.purchaseOrder.findMany({
      where: { status: "received" },
      select: { amount: true, paidAmount: true },
    }),
  ]);

  const dayKeys = lastNDayKeys(TREND_DAYS);
  const trend = buildTrendSeries(dayKeys, trendOrders, trendMoves);
  const topProducts = buildTopProducts(
    trendMoves.filter((move) => move.type === "in" || move.type === "out"),
  );

  const lowStockItems = lowStock;

  const receivableUnpaid = salesForFinance.reduce(
    (sum, o) => sum + unpaidAmount(o.amount, o.paidAmount),
    0,
  );
  const payableUnpaid = purchasesForFinance.reduce(
    (sum, p) => sum + unpaidAmount(p.amount, p.paidAmount),
    0,
  );

  return NextResponse.json({
    stats: {
      productCount,
      lowStockCount: lowStockItems.length,
      productionActive,
      inquiryNew,
      orderPending,
      totalStock: inventorySum._sum.quantity || 0,
      pendingApprovals,
      receivableUnpaid: Math.round(receivableUnpaid * 100) / 100,
      payableUnpaid: Math.round(payableUnpaid * 100) / 100,
    },
    role: user!.role,
    lowStockItems: lowStockItems.slice(0, 8),
    recentInquiries,
    recentOrders,
    charts: {
      trend,
      topProducts,
      days: TREND_DAYS,
    },
  });
}
