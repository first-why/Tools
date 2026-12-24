"use client";

import { useEffect, useState } from "react";
import { RefreshCw } from "lucide-react";
import Link from "next/link";
import { adminFetch } from "@/lib/admin-client";
import {
  ChartSummary,
  OrderTrendChart,
  StockInOutChart,
  TopProductFlowChart,
} from "@/components/admin/charts";
import {
  AdminPageHeader,
  StatCard,
  AdminCard,
  StatusBadge,
  EmptyState,
} from "@/components/admin/ui";
import type { TopProductRow, TrendPoint } from "@/lib/dashboard-charts";
import { formatMoney } from "@/lib/finance";
import { INQUIRY_STATUS, ORDER_STATUS, statusLabel } from "@/lib/utils";

type DashboardData = {
  stats: {
    productCount: number;
    lowStockCount: number;
    productionActive: number;
    inquiryNew: number;
    orderPending: number;
    totalStock: number;
    pendingApprovals: number;
    receivableUnpaid: number;
    payableUnpaid: number;
  };
  role?: "admin" | "staff";
  lowStockItems: Array<{
    quantity: number;
    safetyStock: number;
    product: { name: string; model: string };
  }>;
  recentInquiries: Array<{
    id: string;
    name: string;
    phone: string;
    product?: string | null;
    status: string;
    createdAt: string;
  }>;
  recentOrders: Array<{
    id: string;
    orderNo: string;
    customerName: string;
    productName: string;
    status: string;
    createdAt: string;
  }>;
  charts?: {
    trend: TrendPoint[];
    topProducts: TopProductRow[];
    days: number;
  };
};

export default function AdminDashboardPage() {
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [version, refresh] = useState(0);
  const [refreshedAt, setRefreshedAt] = useState("");

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const res = await adminFetch("/api/admin/dashboard");
        if (cancelled) return;
        if (!res.ok) throw Error();
        const data = (await res.json()) as DashboardData;
        if (cancelled) return;
        setData(data);
        setError(false);
        setRefreshedAt(
          new Date().toLocaleTimeString("zh-CN", { hour12: false }),
        );
      } catch {
        if (!cancelled) setError(true);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [version]);

  const shortcuts = [
    ["/admin/products", "产品管理"],
    ["/admin/inventory", "库存登记"],
    ["/admin/orders", "客户订单"],
    ["/admin/inquiries", "询价跟进"],
    ...(data?.role === "admin"
      ? [
          ["/admin/approvals", "审批中心"],
          ["/admin/users", "员工账号"],
        ]
      : [["/admin/approvals", "我的申请"]]),
  ] as const;

  return (
    <div>
      <AdminPageHeader
        title="工作台总览"
        desc={refreshedAt ? "上次更新 " + refreshedAt : "订单、库存与待办事项"}
        actions={
          <button
            className="inline-flex items-center gap-2 rounded-lg border border-line bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:border-brand"
            disabled={loading}
            onClick={() => {
              setLoading(true);
              refresh((v) => v + 1);
            }}
          >
            <RefreshCw size={15} className={loading ? "animate-spin" : ""} />
            刷新
          </button>
        }
      />
      {error && (
        <div
          role="alert"
          className="mb-4 rounded-lg bg-red-50 p-3 text-sm text-red-700"
        >
          数据加载失败，请点击刷新重试。
        </div>
      )}
      {loading && !data && (
        <div className="mb-4 text-sm text-slate-500">数据加载中...</div>
      )}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 xl:gap-4">
        <StatCard
          label="待收账款"
          value={
            data?.stats.receivableUnpaid != null
              ? `¥${formatMoney(data.stats.receivableUnpaid)}`
              : "-"
          }
          tip="客户订单未结清金额"
          href="/admin/reconciliation"
          accent="brand"
        />
        <StatCard
          label="待付账款"
          value={
            data?.stats.payableUnpaid != null
              ? `¥${formatMoney(data.stats.payableUnpaid)}`
              : "-"
          }
          tip="已入库采购未结清金额"
          href="/admin/reconciliation"
          accent="amber"
        />
        <StatCard
          label="产品数量"
          value={data?.stats.productCount ?? "-"}
          tip="已录入产品型号"
          href="/admin/products"
          accent="brand"
        />
        <StatCard
          label="库存总量"
          value={data?.stats.totalStock ?? "-"}
          tip="所有仓库合计 pcs"
          href="/admin/inventory"
          accent="slate"
        />
        <StatCard
          label="低库存预警"
          value={data?.stats.lowStockCount ?? "-"}
          tip="达到或低于警戒线"
          href="/admin/inventory?low=1"
          accent="red"
        />
        <StatCard
          label="新询价"
          value={data?.stats.inquiryNew ?? "-"}
          tip="待跟进询价"
          href="/admin/inquiries"
          accent="amber"
        />
        <StatCard
          label="待确认订单"
          value={data?.stats.orderPending ?? "-"}
          tip="客户订单待确认"
          href="/admin/orders"
          accent="amber"
        />
        <StatCard
          label={data?.role === "admin" ? "待审批" : "我的待审"}
          value={data?.stats.pendingApprovals ?? "-"}
          tip={
            data?.role === "admin"
              ? "员工提交的变更申请"
              : "等待管理员处理的申请"
          }
          href="/admin/approvals"
          accent="emerald"
        />
      </div>

      {data?.charts && (
        <div className="mt-6 space-y-4">
          <AdminCard>
            <div className="mb-4 flex flex-wrap items-end justify-between gap-2">
              <div>
                <h2 className="font-semibold">业务趋势</h2>
                <p className="mt-1 text-sm text-slate-500">
                  近 {data.charts.days} 天订单与库存进出量汇总
                </p>
              </div>
            </div>
            <ChartSummary trend={data.charts.trend} />
          </AdminCard>

          <div className="grid gap-4 lg:grid-cols-2">
            <AdminCard>
              <h2 className="mb-1 font-semibold">订单趋势</h2>
              <p className="mb-4 text-xs text-slate-500">
                折线分别表示每日订单笔数与销售数量（pcs）
              </p>
              {data.charts.trend.some(
                (d) => d.orderCount > 0 || d.orderQty > 0,
              ) ? (
                <OrderTrendChart data={data.charts.trend} />
              ) : (
                <EmptyState
                  title="暂无订单数据"
                  desc="创建客户订单后，此处将显示趋势折线图"
                />
              )}
            </AdminCard>

            <AdminCard>
              <h2 className="mb-1 font-semibold">出入库对比</h2>
              <p className="mb-4 text-xs text-slate-500">
                绿色为入库、橙色为出库，便于对照产品进出量
              </p>
              {data.charts.trend.some(
                (d) => d.stockIn > 0 || d.stockOut > 0,
              ) ? (
                <StockInOutChart data={data.charts.trend} />
              ) : (
                <EmptyState
                  title="暂无出入库记录"
                  desc="在库存管理中进行入库/出库登记后显示"
                />
              )}
            </AdminCard>
          </div>

          <AdminCard>
            <h2 className="mb-1 font-semibold">产品进出量 Top 5</h2>
            <p className="mb-4 text-xs text-slate-500">
              按近 {data.charts.days} 天入库 + 出库总量排序
            </p>
            <TopProductFlowChart rows={data.charts.topProducts} />
          </AdminCard>
        </div>
      )}

      <div className="mt-6 grid gap-4 lg:grid-cols-3">
        <AdminCard className="lg:col-span-1">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="font-semibold">低库存产品</h2>
            <Link href="/admin/inventory" className="text-sm text-brand">
              全部 →
            </Link>
          </div>
          <div className="space-y-2">
            {!loading && (data?.lowStockItems || []).length === 0 && (
              <EmptyState title="暂无低库存预警" desc="库存充足" />
            )}
            {data?.lowStockItems.map((item) => (
              <div
                key={item.product.model}
                className="flex items-center justify-between rounded-xl bg-red-50/60 px-3 py-2.5 text-sm"
              >
                <div className="min-w-0">
                  <div className="truncate font-medium">
                    {item.product.name}
                  </div>
                  <div className="font-mono text-xs text-slate-500">
                    {item.product.model}
                  </div>
                </div>
                <div className="shrink-0 text-right text-xs font-semibold text-red-600">
                  {item.quantity}
                  <span className="font-normal text-red-400">
                    {" "}
                    / {item.safetyStock}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </AdminCard>

        <AdminCard className="lg:col-span-1">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="font-semibold">待跟进询价</h2>
            <Link href="/admin/inquiries" className="text-sm text-brand">
              全部 →
            </Link>
          </div>
          <div className="space-y-2">
            {!loading && (data?.recentInquiries || []).length === 0 && (
              <EmptyState title="暂无待跟进询价" />
            )}
            {data?.recentInquiries.map((item) => (
              <Link
                key={item.id}
                href="/admin/inquiries"
                className="block rounded-xl border border-slate-100 bg-slate-50/80 px-3 py-2.5 transition hover:border-brand/30 hover:bg-brand/5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="truncate text-sm font-medium">
                      {item.name}
                    </div>
                    <div className="mt-0.5 truncate text-xs text-slate-500">
                      {item.phone}
                      {item.product ? ` · ${item.product}` : ""}
                    </div>
                  </div>
                  <StatusBadge
                    status={item.status}
                    label={statusLabel(INQUIRY_STATUS, item.status)}
                  />
                </div>
              </Link>
            ))}
          </div>
        </AdminCard>

        <AdminCard className="lg:col-span-1">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="font-semibold">待处理订单</h2>
            <Link href="/admin/orders" className="text-sm text-brand">
              全部 →
            </Link>
          </div>
          <div className="space-y-2">
            {!loading && (data?.recentOrders || []).length === 0 && (
              <EmptyState title="暂无待处理订单" />
            )}
            {data?.recentOrders.map((item) => (
              <Link
                key={item.id}
                href="/admin/orders"
                className="block rounded-xl border border-slate-100 bg-slate-50/80 px-3 py-2.5 transition hover:border-brand/30 hover:bg-brand/5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="truncate text-sm font-medium">
                      {item.orderNo}
                    </div>
                    <div className="mt-0.5 truncate text-xs text-slate-500">
                      {item.customerName} · {item.productName}
                    </div>
                  </div>
                  <StatusBadge
                    status={item.status}
                    label={statusLabel(ORDER_STATUS, item.status)}
                  />
                </div>
              </Link>
            ))}
          </div>
        </AdminCard>
      </div>

      <AdminCard className="mt-4">
        <h2 className="mb-3 font-semibold">快捷入口</h2>
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {shortcuts.map(([href, label]) => (
            <Link
              key={href}
              href={href}
              className="rounded-xl border border-slate-200 px-4 py-3 text-sm font-medium text-slate-700 transition hover:border-brand hover:bg-brand/5 hover:text-brand"
            >
              {label}
            </Link>
          ))}
        </div>
      </AdminCard>
    </div>
  );
}
