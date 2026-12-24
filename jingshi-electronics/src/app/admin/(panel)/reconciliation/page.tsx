"use client";

import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import { adminFetch } from "@/lib/admin-client";
import {
  AdminPageHeader,
  btnGhost,
  btnPrimary,
  fieldClass,
  FilterTabs,
  StatusBadge,
  StatCard,
} from "@/components/admin/ui";
import {
  AdminTableToolbar,
  DataTable,
  TableAction,
  filterByKeyword,
  type DataColumn,
} from "@/components/admin/data-table";
import { AdminDrawer } from "@/components/admin/drawer";
import { formatMoney } from "@/lib/finance";
import { getMutationFeedback } from "@/lib/admin-form";
import { PAYMENT_STATUS, statusLabel } from "@/lib/utils";

type Summary = {
  receivableTotal: number;
  receivablePaid: number;
  receivableUnpaid: number;
  payableTotal: number;
  payablePaid: number;
  payableUnpaid: number;
};

type SalesRow = {
  id: string;
  orderNo: string;
  customerName: string;
  amount?: number | null;
  paidAmount: number;
  paymentStatus: string;
  unpaid: number;
};

type PurchaseRow = {
  id: string;
  orderNo: string;
  supplierName: string;
  amount?: number | null;
  paidAmount: number;
  paymentStatus: string;
  unpaid: number;
};

type PaymentRow = {
  id: string;
  type: string;
  refType: string;
  refId: string;
  orderNo?: string | null;
  partyName?: string | null;
  amount: number;
  method?: string | null;
  remark?: string | null;
  operator?: string | null;
  paidAt: string;
};

export default function ReconciliationPage() {
  const [tab, setTab] = useState("receivable");
  const [summary, setSummary] = useState<Summary | null>(null);
  const [sales, setSales] = useState<SalesRow[]>([]);
  const [purchases, setPurchases] = useState<PurchaseRow[]>([]);
  const [payments, setPayments] = useState<PaymentRow[]>([]);
  const [message, setMessage] = useState("");
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [keyword, setKeyword] = useState("");

  const filteredSales = useMemo(
    () => filterByKeyword(sales, keyword, (r) => [r.orderNo, r.customerName]),
    [sales, keyword],
  );
  const filteredPurchases = useMemo(
    () =>
      filterByKeyword(purchases, keyword, (r) => [r.orderNo, r.supplierName]),
    [purchases, keyword],
  );
  const filteredPayments = useMemo(
    () =>
      filterByKeyword(payments, keyword, (p) => [
        p.partyName,
        p.orderNo,
        p.method,
        p.operator,
        p.remark,
      ]),
    [payments, keyword],
  );

  const [payForm, setPayForm] = useState({
    refType: "sales_order" as "sales_order" | "purchase_order",
    refId: "",
    label: "",
    type: "receive" as "receive" | "pay",
    amount: "",
    method: "银行转账",
    remark: "",
  });

  const reload = useCallback(
    (signal?: AbortSignal) =>
      adminFetch("/api/admin/reconciliation", { signal })
        .then(async (res) => {
          if (signal?.aborted) return;
          if (!res.ok) {
            setMessage("对账数据加载失败，请重试");
            return;
          }
          const data = await res.json();
          if (signal?.aborted) return;
          setSummary(data.summary);
          setSales(data.salesWithBalance || []);
          setPurchases(data.purchasesWithBalance || []);
          setPayments(data.recentPayments || []);
        })
        .catch(() => {
          if (!signal?.aborted) setMessage("网络不可用，请稍后重试");
        }),
    [],
  );

  useEffect(() => {
    const controller = new AbortController();
    void reload(controller.signal);
    return () => controller.abort();
  }, [reload]);

  function openPayment(
    type: "receive" | "pay",
    refType: "sales_order" | "purchase_order",
    row: {
      id: string;
      orderNo: string;
      unpaid: number;
      customerName?: string;
      supplierName?: string;
    },
  ) {
    setPayForm({
      refType,
      refId: row.id,
      label: `${row.orderNo} · ${row.customerName || row.supplierName || ""}`,
      type,
      amount: String(row.unpaid),
      method: "银行转账",
      remark: "",
    });
    setMessage("");
    setDrawerOpen(true);
  }

  function closeDrawer() {
    setDrawerOpen(false);
    setPayForm((f) => ({ ...f, refId: "", label: "", amount: "" }));
    setMessage("");
  }

  async function submitPayment(e: FormEvent) {
    e.preventDefault();
    setMessage("");
    const res = await adminFetch("/api/admin/payments", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        type: payForm.type,
        refType: payForm.refType,
        refId: payForm.refId,
        amount: Number(payForm.amount),
        method: payForm.method,
        remark: payForm.remark || null,
      }),
    });
    const data = await res.json().catch(() => ({}));
    const feedback = getMutationFeedback(res, data);
    if (!feedback.ok) {
      setMessage(feedback.message);
      return;
    }
    setMessage(feedback.pending ? feedback.message : "收付款已登记");
    if (!feedback.pending) closeDrawer();
    await reload();
  }

  const salesColumns: DataColumn<SalesRow>[] = [
    {
      key: "orderNo",
      header: "订单号",
      render: (r) => <span className="font-mono font-medium">{r.orderNo}</span>,
    },
    { key: "customer", header: "客户", render: (r) => r.customerName },
    {
      key: "amount",
      header: "应收",
      className: "text-right",
      cellClassName: "text-right tabular-nums",
      render: (r) => `¥${formatMoney(r.amount)}`,
    },
    {
      key: "paid",
      header: "已收",
      className: "text-right",
      cellClassName: "text-right tabular-nums",
      render: (r) => `¥${formatMoney(r.paidAmount)}`,
    },
    {
      key: "unpaid",
      header: "待收",
      className: "text-right",
      cellClassName: "text-right tabular-nums font-semibold text-brand",
      render: (r) => `¥${formatMoney(r.unpaid)}`,
    },
    {
      key: "status",
      header: "状态",
      render: (r) => (
        <StatusBadge
          status={r.paymentStatus}
          label={statusLabel(PAYMENT_STATUS, r.paymentStatus)}
        />
      ),
    },
    {
      key: "actions",
      header: "操作",
      className: "text-right",
      cellClassName: "text-right",
      render: (r) => (
        <TableAction onClick={() => openPayment("receive", "sales_order", r)}>
          登记收款
        </TableAction>
      ),
    },
  ];

  const purchaseColumns: DataColumn<PurchaseRow>[] = [
    {
      key: "orderNo",
      header: "采购单号",
      render: (r) => <span className="font-mono font-medium">{r.orderNo}</span>,
    },
    { key: "supplier", header: "供应商", render: (r) => r.supplierName },
    {
      key: "amount",
      header: "应付",
      className: "text-right",
      cellClassName: "text-right tabular-nums",
      render: (r) => `¥${formatMoney(r.amount)}`,
    },
    {
      key: "paid",
      header: "已付",
      className: "text-right",
      cellClassName: "text-right tabular-nums",
      render: (r) => `¥${formatMoney(r.paidAmount)}`,
    },
    {
      key: "unpaid",
      header: "待付",
      className: "text-right",
      cellClassName: "text-right tabular-nums font-semibold text-amber-700",
      render: (r) => `¥${formatMoney(r.unpaid)}`,
    },
    {
      key: "status",
      header: "状态",
      render: (r) => (
        <StatusBadge
          status={r.paymentStatus}
          label={statusLabel(PAYMENT_STATUS, r.paymentStatus)}
        />
      ),
    },
    {
      key: "actions",
      header: "操作",
      className: "text-right",
      cellClassName: "text-right",
      render: (r) => (
        <TableAction onClick={() => openPayment("pay", "purchase_order", r)}>
          登记付款
        </TableAction>
      ),
    },
  ];

  const tabOptions = [
    { value: "receivable", label: "应收账款" },
    { value: "payable", label: "应付账款" },
    { value: "payments", label: "收付记录" },
  ] as const;

  const activeCount =
    tab === "receivable"
      ? filteredSales.length
      : tab === "payable"
        ? filteredPurchases.length
        : filteredPayments.length;

  const listToolbar = (
    <AdminTableToolbar>
      <div className="flex min-w-[200px] flex-1 flex-wrap items-center gap-2">
        <input
          className={fieldClass + " max-w-xs !py-2 text-sm"}
          placeholder={
            tab === "receivable"
              ? "搜索订单号、客户..."
              : tab === "payable"
                ? "搜索单号、供应商..."
                : "搜索客户/供应商、订单号..."
          }
          value={keyword}
          onChange={(e) => setKeyword(e.target.value)}
        />
        <FilterTabs
          compact
          value={tab}
          onChange={setTab}
          options={[...tabOptions]}
        />
      </div>
      <span className="text-xs text-slate-500">{activeCount} 条</span>
    </AdminTableToolbar>
  );

  const paymentColumns: DataColumn<PaymentRow>[] = [
    {
      key: "type",
      header: "类型",
      render: (p) => (
        <span
          className={
            p.type === "receive" ? "text-emerald-700" : "text-amber-700"
          }
        >
          {p.type === "receive" ? "收款" : "付款"}
        </span>
      ),
    },
    {
      key: "party",
      header: "客户/供应商",
      render: (p) => (
        <div>
          <div className="font-medium">{p.partyName || "—"}</div>
          {p.orderNo && (
            <div className="font-mono text-xs text-slate-500">{p.orderNo}</div>
          )}
        </div>
      ),
    },
    {
      key: "amount",
      header: "金额",
      className: "text-right",
      cellClassName: "text-right tabular-nums font-medium",
      render: (p) => `¥${formatMoney(p.amount)}`,
    },
    { key: "method", header: "方式", render: (p) => p.method || "—" },
    { key: "operator", header: "操作人", render: (p) => p.operator || "—" },
    {
      key: "paidAt",
      header: "时间",
      render: (p) => (
        <span className="text-xs text-slate-500">
          {new Date(p.paidAt).toLocaleString("zh-CN")}
        </span>
      ),
    },
  ];

  return (
    <div>
      <AdminPageHeader
        title="对账中心"
        desc="管理客户应收与供应商应付，登记实际收付款并跟踪结清状态。"
        actions={
          <a
            className={btnGhost}
            download
            href="/api/admin/export?type=payments"
          >
            导出收付款 CSV
          </a>
        }
      />

      {summary && (
        <div className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <StatCard
            label="应收总额"
            value={`¥${formatMoney(summary.receivableTotal)}`}
            tip={`已收 ¥${formatMoney(summary.receivablePaid)} · 待收 ¥${formatMoney(summary.receivableUnpaid)}`}
            accent="brand"
          />
          <StatCard
            label="应付总额"
            value={`¥${formatMoney(summary.payableTotal)}`}
            tip={`已付 ¥${formatMoney(summary.payablePaid)} · 待付 ¥${formatMoney(summary.payableUnpaid)}`}
            accent="amber"
          />
          <StatCard
            label="净应收"
            value={`¥${formatMoney(summary.receivableUnpaid - summary.payableUnpaid)}`}
            tip="待收 − 待付（简化口径）"
            accent="emerald"
          />
        </div>
      )}

      {tab === "receivable" && (
        <DataTable
          compact
          data={filteredSales}
          rowKey={(r) => r.id}
          columns={salesColumns}
          onRowClick={(r) => openPayment("receive", "sales_order", r)}
          emptyTitle="暂无待收款项"
          emptyDesc={keyword ? "未找到匹配记录" : "客户订单均已结清"}
          toolbar={listToolbar}
        />
      )}

      {tab === "payable" && (
        <DataTable
          compact
          data={filteredPurchases}
          rowKey={(r) => r.id}
          columns={purchaseColumns}
          onRowClick={(r) => openPayment("pay", "purchase_order", r)}
          emptyTitle="暂无待付款项"
          emptyDesc={keyword ? "未找到匹配记录" : "已入库采购均已结清"}
          toolbar={listToolbar}
        />
      )}

      {tab === "payments" && (
        <DataTable
          compact
          data={filteredPayments}
          rowKey={(p) => p.id}
          columns={paymentColumns}
          emptyTitle="暂无收付记录"
          emptyDesc={keyword ? "未找到匹配记录" : undefined}
          toolbar={listToolbar}
        />
      )}

      <AdminDrawer
        open={drawerOpen}
        onClose={closeDrawer}
        title={payForm.type === "receive" ? "登记收款" : "登记付款"}
        footer={
          <div className="flex gap-2">
            <button type="submit" form="payment-form" className={btnPrimary}>
              确认登记
            </button>
            <button type="button" className={btnGhost} onClick={closeDrawer}>
              取消
            </button>
          </div>
        }
      >
        <form id="payment-form" onSubmit={submitPayment} className="space-y-3">
          <div className="rounded-xl bg-brand/5 px-3 py-2 text-sm text-brand">
            {payForm.type === "receive" ? "收款" : "付款"}：{payForm.label}
          </div>
          <input
            className={fieldClass}
            required
            type="number"
            step="0.01"
            min="0.01"
            placeholder="金额 *"
            value={payForm.amount}
            onChange={(e) => setPayForm({ ...payForm, amount: e.target.value })}
          />
          <select
            className={fieldClass}
            value={payForm.method}
            onChange={(e) => setPayForm({ ...payForm, method: e.target.value })}
          >
            <option value="银行转账">银行转账</option>
            <option value="现金">现金</option>
            <option value="承兑汇票">承兑汇票</option>
            <option value="其他">其他</option>
          </select>
          <textarea
            className={fieldClass}
            rows={2}
            placeholder="备注"
            value={payForm.remark}
            onChange={(e) => setPayForm({ ...payForm, remark: e.target.value })}
          />
          {message && <div className="text-sm text-brand">{message}</div>}
        </form>
      </AdminDrawer>
    </div>
  );
}
