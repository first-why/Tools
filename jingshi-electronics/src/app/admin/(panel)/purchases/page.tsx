"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";
import { adminFetch } from "@/lib/admin-client";
import {
  AdminPageHeader,
  btnGhost,
  btnPrimary,
  btnDanger,
  fieldClass,
  FilterTabs,
  StatusBadge,
} from "@/components/admin/ui";
import {
  AdminTableToolbar,
  DataTable,
  TableAction,
  type DataColumn,
} from "@/components/admin/data-table";
import { AdminDrawer } from "@/components/admin/drawer";
import { formatMoney } from "@/lib/finance";
import { getMutationFeedback } from "@/lib/admin-form";
import { PAYMENT_STATUS, PURCHASE_STATUS, statusLabel } from "@/lib/utils";

type PurchaseOrder = {
  id: string;
  orderNo: string;
  supplierName: string;
  phone?: string | null;
  productName: string;
  model?: string | null;
  quantity: number;
  unitPrice?: number | null;
  amount?: number | null;
  paidAmount: number;
  paymentStatus: string;
  status: string;
  receivedAt?: string | null;
  remark?: string | null;
  createdAt: string;
};

const emptyForm = {
  orderNo: "",
  supplierName: "",
  phone: "",
  productName: "",
  model: "",
  quantity: "1000",
  unitPrice: "",
  amount: "",
  status: "pending",
  remark: "",
};

export default function AdminPurchasesPage() {
  const [purchases, setPurchases] = useState<PurchaseOrder[]>([]);
  const [form, setForm] = useState(emptyForm);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [filter, setFilter] = useState("all");
  const [keyword, setKeyword] = useState("");
  const [message, setMessage] = useState("");

  async function reload(status = filter) {
    const q = status === "all" ? "" : `?status=${status}`;
    const res = await adminFetch(`/api/admin/purchases${q}`);
    if (!res.ok) return;
    const data = await res.json();
    setPurchases(data.purchases || []);
  }

  useEffect(() => {
    const controller = new AbortController();
    void (async () => {
      const q = filter === "all" ? "" : `?status=${filter}`;
      const res = await adminFetch(`/api/admin/purchases${q}`, {
        signal: controller.signal,
      });
      if (controller.signal.aborted || !res.ok) return;
      const data = await res.json();
      setPurchases(data.purchases || []);
    })();
    return () => controller.abort();
  }, [filter]);

  const filtered = useMemo(() => {
    const q = keyword.trim().toLowerCase();
    if (!q) return purchases;
    return purchases.filter(
      (r) =>
        r.orderNo.toLowerCase().includes(q) ||
        r.supplierName.toLowerCase().includes(q) ||
        r.productName.toLowerCase().includes(q) ||
        (r.model || "").toLowerCase().includes(q),
    );
  }, [purchases, keyword]);

  function openCreate() {
    setEditingId(null);
    setForm(emptyForm);
    setMessage("");
    setDrawerOpen(true);
  }

  function startEdit(row: PurchaseOrder) {
    setEditingId(row.id);
    setForm({
      orderNo: row.orderNo,
      supplierName: row.supplierName,
      phone: row.phone || "",
      productName: row.productName,
      model: row.model || "",
      quantity: String(row.quantity),
      unitPrice: row.unitPrice != null ? String(row.unitPrice) : "",
      amount: row.amount != null ? String(row.amount) : "",
      status: row.status,
      remark: row.remark || "",
    });
    setMessage("");
    setDrawerOpen(true);
  }

  function closeDrawer() {
    setDrawerOpen(false);
    setEditingId(null);
    setForm(emptyForm);
    setMessage("");
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setMessage("");
    const payload = {
      ...form,
      quantity: Number(form.quantity),
      unitPrice: form.unitPrice ? Number(form.unitPrice) : null,
      amount: form.amount ? Number(form.amount) : null,
    };
    const res = await adminFetch(
      editingId ? `/api/admin/purchases/${editingId}` : "/api/admin/purchases",
      {
        method: editingId ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      },
    );
    const data = await res.json().catch(() => ({}));
    const feedback = getMutationFeedback(res, data);
    if (!feedback.ok) {
      setMessage(feedback.message);
      return;
    }
    setMessage(
      feedback.pending
        ? feedback.message
        : editingId
          ? "采购单已更新"
          : "采购单已创建",
    );
    if (!feedback.pending) closeDrawer();
    await reload();
  }

  async function remove(id: string) {
    if (!confirm("确定删除该采购单？")) return;
    const res = await adminFetch(`/api/admin/purchases/${id}`, {
      method: "DELETE",
    });
    const data = await res.json().catch(() => ({}));
    const feedback = getMutationFeedback(res, data);
    if (!feedback.ok) {
      setMessage(feedback.message);
      return;
    }
    if (editingId === id) closeDrawer();
    await reload();
  }

  const columns: DataColumn<PurchaseOrder>[] = [
    {
      key: "orderNo",
      header: "采购单号",
      render: (r) => <span className="font-mono font-medium">{r.orderNo}</span>,
    },
    {
      key: "supplier",
      header: "供应商",
      render: (r) => r.supplierName,
    },
    {
      key: "product",
      header: "产品",
      render: (r) => (
        <div>
          <div>{r.productName}</div>
          {r.model && (
            <div className="font-mono text-xs text-slate-500">{r.model}</div>
          )}
        </div>
      ),
    },
    {
      key: "qty",
      header: "数量",
      className: "text-right",
      cellClassName: "text-right tabular-nums",
      render: (r) => r.quantity.toLocaleString(),
    },
    {
      key: "amount",
      header: "金额",
      className: "text-right",
      cellClassName: "text-right tabular-nums",
      render: (r) => (r.amount != null ? `¥${formatMoney(r.amount)}` : "—"),
    },
    {
      key: "status",
      header: "状态",
      render: (r) => (
        <div className="flex flex-col gap-1">
          <StatusBadge
            status={r.status}
            label={statusLabel(PURCHASE_STATUS, r.status)}
          />
          <StatusBadge
            status={r.paymentStatus}
            label={statusLabel(PAYMENT_STATUS, r.paymentStatus)}
          />
        </div>
      ),
    },
    {
      key: "actions",
      header: "操作",
      className: "text-right",
      cellClassName: "text-right",
      render: (r) => (
        <>
          <TableAction onClick={() => startEdit(r)}>编辑</TableAction>
          <TableAction danger onClick={() => remove(r.id)}>
            删除
          </TableAction>
        </>
      ),
    },
  ];

  return (
    <div>
      <AdminPageHeader
        title="采购进货"
        desc="表格管理采购单，「已入库」自动增加库存。"
        actions={
          <button type="button" className={btnPrimary} onClick={openCreate}>
            + 新建采购单
          </button>
        }
      />

      <DataTable
        compact
        data={filtered}
        rowKey={(r) => r.id}
        columns={columns}
        onRowClick={startEdit}
        emptyTitle="暂无采购单"
        emptyDesc="点击右上角新建采购单"
        toolbar={
          <AdminTableToolbar>
            <input
              className={fieldClass + " max-w-xs !py-2 text-sm"}
              placeholder="搜索单号、供应商、型号..."
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
            />
            <FilterTabs
              compact
              value={filter}
              onChange={setFilter}
              options={[
                { value: "all", label: "全部" },
                ...PURCHASE_STATUS.map((s) => ({
                  value: s.value,
                  label: s.label,
                })),
              ]}
            />
            <span className="ml-auto text-xs text-slate-500">
              {filtered.length} 条
            </span>
          </AdminTableToolbar>
        }
      />

      <AdminDrawer
        open={drawerOpen}
        onClose={closeDrawer}
        wide
        title={editingId ? "编辑采购单" : "新建采购单"}
        footer={
          <div className="flex gap-2">
            <button type="submit" form="purchase-form" className={btnPrimary}>
              {editingId ? "保存" : "创建"}
            </button>
            {editingId && (
              <button
                type="button"
                className={btnDanger}
                onClick={() => remove(editingId)}
              >
                删除
              </button>
            )}
            <button type="button" className={btnGhost} onClick={closeDrawer}>
              取消
            </button>
          </div>
        }
      >
        <form id="purchase-form" onSubmit={onSubmit} className="space-y-3">
          <input
            className={fieldClass}
            required
            placeholder="采购单号 *"
            value={form.orderNo}
            onChange={(e) => setForm({ ...form, orderNo: e.target.value })}
          />
          <input
            className={fieldClass}
            required
            placeholder="供应商 *"
            value={form.supplierName}
            onChange={(e) => setForm({ ...form, supplierName: e.target.value })}
          />
          <input
            className={fieldClass}
            placeholder="供应商电话"
            value={form.phone}
            onChange={(e) => setForm({ ...form, phone: e.target.value })}
          />
          <input
            className={fieldClass}
            required
            placeholder="产品名称 *"
            value={form.productName}
            onChange={(e) => setForm({ ...form, productName: e.target.value })}
          />
          <input
            className={fieldClass}
            placeholder="型号"
            value={form.model}
            onChange={(e) => setForm({ ...form, model: e.target.value })}
          />
          <div className="grid grid-cols-2 gap-2">
            <input
              className={fieldClass}
              required
              placeholder="数量 *"
              value={form.quantity}
              onChange={(e) => setForm({ ...form, quantity: e.target.value })}
            />
            <input
              className={fieldClass}
              placeholder="单价"
              value={form.unitPrice}
              onChange={(e) => setForm({ ...form, unitPrice: e.target.value })}
            />
          </div>
          <input
            className={fieldClass}
            placeholder="金额"
            value={form.amount}
            onChange={(e) => setForm({ ...form, amount: e.target.value })}
          />
          <select
            className={fieldClass}
            value={form.status}
            onChange={(e) => setForm({ ...form, status: e.target.value })}
          >
            {PURCHASE_STATUS.map((s) => (
              <option key={s.value} value={s.value}>
                {s.label}
              </option>
            ))}
          </select>
          <textarea
            className={fieldClass}
            rows={2}
            placeholder="备注"
            value={form.remark}
            onChange={(e) => setForm({ ...form, remark: e.target.value })}
          />
          {message && <div className="text-sm text-brand">{message}</div>}
        </form>
      </AdminDrawer>
    </div>
  );
}
