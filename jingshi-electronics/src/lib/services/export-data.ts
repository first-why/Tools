import { toCsv } from "@/lib/csv-export";
import {
  buildPsiReport,
  enrichPaymentRecords,
  parsePeriod,
} from "@/lib/psi-report";
import { prisma } from "@/lib/prisma";
import {
  statusLabel,
  ORDER_STATUS,
  INQUIRY_STATUS,
  PURCHASE_STATUS,
  PAYMENT_STATUS,
} from "@/lib/utils";

export async function exportCsv(type: string, month?: string | null) {
  switch (type) {
    case "orders": {
      const rows = await prisma.salesOrder.findMany({
        orderBy: { createdAt: "desc" },
      });
      return toCsv([
        [
          "订单号",
          "客户",
          "公司",
          "电话",
          "产品",
          "型号",
          "数量",
          "金额",
          "已付",
          "结清",
          "状态",
          "创建时间",
        ],
        ...rows.map((r) => [
          r.orderNo,
          r.customerName,
          r.companyName || "",
          r.phone,
          r.productName,
          r.model || "",
          String(r.quantity),
          String(r.amount ?? ""),
          String(r.paidAmount),
          statusLabel(PAYMENT_STATUS, r.paymentStatus),
          statusLabel(ORDER_STATUS, r.status),
          r.createdAt.toISOString(),
        ]),
      ]);
    }
    case "inventory": {
      const rows = await prisma.inventory.findMany({
        include: { product: true },
        orderBy: { updatedAt: "desc" },
      });
      return toCsv([
        ["产品", "型号", "分类", "库存", "安全库存", "仓库", "库位"],
        ...rows.map((r) => [
          r.product.name,
          r.product.model,
          r.product.category,
          String(r.quantity),
          String(r.safetyStock),
          r.warehouse,
          r.location || "",
        ]),
      ]);
    }
    case "inquiries": {
      const rows = await prisma.inquiry.findMany({
        orderBy: { createdAt: "desc" },
      });
      return toCsv([
        [
          "姓名",
          "公司",
          "电话",
          "邮箱",
          "意向产品",
          "状态",
          "留言",
          "创建时间",
        ],
        ...rows.map((r) => [
          r.name,
          r.companyName || "",
          r.phone,
          r.email || "",
          r.product || "",
          statusLabel(INQUIRY_STATUS, r.status),
          r.message,
          r.createdAt.toISOString(),
        ]),
      ]);
    }
    case "customers": {
      const rows = await prisma.customer.findMany({
        orderBy: { updatedAt: "desc" },
      });
      return toCsv([
        ["姓名", "公司", "电话", "邮箱", "备注", "创建时间"],
        ...rows.map((r) => [
          r.name,
          r.companyName || "",
          r.phone,
          r.email || "",
          r.remark || "",
          r.createdAt.toISOString(),
        ]),
      ]);
    }
    case "purchases": {
      const rows = await prisma.purchaseOrder.findMany({
        orderBy: { createdAt: "desc" },
      });
      return toCsv([
        [
          "采购单号",
          "供应商",
          "产品",
          "型号",
          "数量",
          "金额",
          "已付",
          "状态",
          "结清",
          "入库时间",
        ],
        ...rows.map((r) => [
          r.orderNo,
          r.supplierName,
          r.productName,
          r.model || "",
          String(r.quantity),
          String(r.amount ?? ""),
          String(r.paidAmount),
          statusLabel(PURCHASE_STATUS, r.status),
          statusLabel(PAYMENT_STATUS, r.paymentStatus),
          r.receivedAt?.toISOString() || "",
        ]),
      ]);
    }
    case "logs": {
      const rows = await prisma.auditLog.findMany({
        orderBy: { createdAt: "desc" },
        take: 5000,
      });
      return toCsv([
        ["时间", "操作人", "动作", "模块", "摘要"],
        ...rows.map((r) => [
          r.createdAt.toISOString(),
          `${r.displayName || r.username}`,
          r.action,
          r.entity,
          r.summary,
        ]),
      ]);
    }
    case "payments": {
      const rows = await prisma.paymentRecord.findMany({
        orderBy: { paidAt: "desc" },
      });
      const enriched = await enrichPaymentRecords(rows);
      return toCsv([
        [
          "类型",
          "客户/供应商",
          "订单号",
          "金额",
          "方式",
          "操作人",
          "备注",
          "时间",
        ],
        ...enriched.map((r) => [
          r.type === "receive" ? "收款" : "付款",
          r.partyName || "",
          r.orderNo || "",
          String(r.amount),
          r.method || "",
          r.operator || "",
          r.remark || "",
          r.paidAt.toISOString(),
        ]),
      ]);
    }
    case "psi": {
      const params = new URLSearchParams(month ? { month } : {});
      const period = parsePeriod(params);
      const report = await buildPsiReport(period.start, period.end);
      const header = [
        "产品",
        "型号",
        "进货pcs",
        "销售pcs",
        "入库",
        "出库",
        "现库存",
      ];
      return toCsv([
        header,
        ...report.products.map((p) => [
          p.name,
          p.model,
          String(p.purchaseQty),
          String(p.salesQty),
          String(p.stockIn),
          String(p.stockOut),
          String(p.currentStock),
        ]),
      ]);
    }
    default:
      throw new Error("不支持的导出类型");
  }
}
