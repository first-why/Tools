"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { adminFetch } from "@/lib/admin-client";
import { AdminPageHeader, StatCard, fieldClass } from "@/components/admin/ui";
import {
  AdminTableToolbar,
  DataTable,
  filterByKeyword,
  type DataColumn,
} from "@/components/admin/data-table";
import { formatMoney } from "@/lib/finance";

type Summary = {
  purchaseQty: number;
  purchaseAmount: number;
  salesQty: number;
  salesAmount: number;
  stockIn: number;
  stockOut: number;
  currentStock: number;
  netStockChange: number;
};

type ProductRow = {
  productId: string;
  name: string;
  model: string;
  purchaseQty: number;
  salesQty: number;
  stockIn: number;
  stockOut: number;
  currentStock: number;
};

export default function PsiPage() {
  const now = new Date();
  const defaultMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
  const [month, setMonth] = useState(defaultMonth);
  const [label, setLabel] = useState("");
  const [summary, setSummary] = useState<Summary | null>(null);
  const [products, setProducts] = useState<ProductRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [keyword, setKeyword] = useState("");

  const filteredProducts = useMemo(
    () => filterByKeyword(products, keyword, (p) => [p.name, p.model]),
    [products, keyword],
  );

  useEffect(() => {
    const controller = new AbortController();
    void (async () => {
      setLoading(true);
      const res = await adminFetch(`/api/admin/psi?month=${month}`, {
        signal: controller.signal,
      });
      if (controller.signal.aborted || !res.ok) {
        setLoading(false);
        return;
      }
      const data = await res.json();
      setLabel(data.period?.label || month);
      setSummary(data.summary);
      setProducts(data.products || []);
      setLoading(false);
    })();
    return () => controller.abort();
  }, [month]);

  const columns: DataColumn<ProductRow>[] = [
    {
      key: "name",
      header: "产品",
      render: (p) => <span className="font-medium">{p.name}</span>,
    },
    {
      key: "model",
      header: "型号",
      render: (p) => (
        <span className="font-mono text-xs text-slate-500">{p.model}</span>
      ),
    },
    {
      key: "purchaseQty",
      header: "进货 pcs",
      className: "text-right",
      cellClassName: "text-right tabular-nums",
      render: (p) => p.purchaseQty || "—",
    },
    {
      key: "salesQty",
      header: "销售 pcs",
      className: "text-right",
      cellClassName: "text-right tabular-nums",
      render: (p) => p.salesQty || "—",
    },
    {
      key: "stockIn",
      header: "入库",
      className: "text-right",
      cellClassName: "text-right tabular-nums text-emerald-600",
      render: (p) => p.stockIn || "—",
    },
    {
      key: "stockOut",
      header: "出库",
      className: "text-right",
      cellClassName: "text-right tabular-nums text-amber-600",
      render: (p) => p.stockOut || "—",
    },
    {
      key: "currentStock",
      header: "现库存",
      className: "text-right",
      cellClassName: "text-right tabular-nums font-semibold",
      render: (p) => p.currentStock,
    },
  ];

  return (
    <div>
      <AdminPageHeader
        title="进销存报表"
        desc="汇总进货、销售与库存变动。采购「已入库」计为进，客户订单「已发货/已完成」计为销。"
        actions={
          <input
            type="month"
            className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
            value={month}
            onChange={(e) => setMonth(e.target.value)}
          />
        }
      />

      {loading && (
        <div className="mb-4 text-sm text-slate-500">报表加载中...</div>
      )}

      {summary && (
        <>
          <p className="mb-4 text-sm text-slate-500">统计周期：{label}</p>
          <div className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard
              label="进货"
              value={`${summary.purchaseQty.toLocaleString()} pcs`}
              tip={`金额 ¥${formatMoney(summary.purchaseAmount)}`}
              href="/admin/purchases"
              accent="brand"
            />
            <StatCard
              label="销售"
              value={`${summary.salesQty.toLocaleString()} pcs`}
              tip={`金额 ¥${formatMoney(summary.salesAmount)}`}
              href="/admin/orders"
              accent="emerald"
            />
            <StatCard
              label="入库 / 出库"
              value={`${summary.stockIn} / ${summary.stockOut}`}
              tip="含采购入库、销售出库及手工登记"
              href="/admin/inventory"
              accent="amber"
            />
            <StatCard
              label="当前库存"
              value={summary.currentStock.toLocaleString()}
              tip={`本期净变动 ${summary.netStockChange >= 0 ? "+" : ""}${summary.netStockChange} pcs`}
              href="/admin/inventory"
              accent="slate"
            />
          </div>
        </>
      )}

      <DataTable
        compact
        data={filteredProducts}
        rowKey={(p) => p.productId}
        columns={columns}
        pageSize={20}
        emptyTitle={loading ? "加载中..." : "暂无进销存明细"}
        emptyDesc={
          keyword
            ? "未找到匹配产品"
            : "请先登记采购进货与客户订单，并完成入库/发货"
        }
        toolbar={
          <AdminTableToolbar>
            <div className="flex flex-1 flex-wrap items-center gap-2">
              <h2 className="font-semibold">分产品明细</h2>
              <input
                className={fieldClass + " max-w-xs !py-2 text-sm"}
                placeholder="搜索产品、型号..."
                value={keyword}
                onChange={(e) => setKeyword(e.target.value)}
              />
            </div>
            <Link
              href="/admin/reconciliation"
              className="text-sm text-brand hover:underline"
            >
              前往对账中心 →
            </Link>
            <span className="text-xs text-slate-500">
              {filteredProducts.length} 条
            </span>
          </AdminTableToolbar>
        }
      />
    </div>
  );
}
