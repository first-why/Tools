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
import { ORDER_STATUS, statusLabel } from "@/lib/utils";
import { getMutationFeedback, toDateInput } from "@/lib/admin-form";

type CustomerOption = {
  id: string;
  name: string;
  companyName?: string | null;
  phone: string;
};

type SalesOrder = {
  id: string;
  orderNo: string;
  customerId?: string | null;
  customerName: string;
  companyName?: string | null;
  phone: string;
  productName: string;
  model?: string | null;
  quantity: number;
  unitPrice?: number | null;
  amount?: number | null;
  status: string;
  dueDate?: string | null;
  remark?: string | null;
  createdAt: string;
};

const emptyForm = {
  orderNo: "",
  customerId: "",
  customerName: "",
  companyName: "",
  phone: "",
  productName: "",
  model: "",
  quantity: "1000",
  unitPrice: "",
  amount: "",
  status: "pending",
  dueDate: "",
  remark: "",
};

export default function AdminOrdersPage() {
  const [orders, setOrders] = useState<SalesOrder[]>([]);
  const [form, setForm] = useState(emptyForm);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [filter, setFilter] = useState("all");
  const [keyword, setKeyword] = useState("");
  const [message, setMessage] = useState("");
  const [customers, setCustomers] = useState<CustomerOption[]>([]);

  async function reload(status = filter) {
    const q = status === "all" ? "" : `?status=${status}`;
    const res = await adminFetch(`/api/admin/orders${q}`);
    if (!res.ok) return;
    const data = await res.json();
    setOrders(data.orders || []);
  }

  useEffect(() => {
    const controller = new AbortController();
    void (async () => {
      const q = filter === "all" ? "" : `?status=${filter}`;
      const res = await adminFetch(`/api/admin/orders${q}`, {
        signal: controller.signal,
      });
      if (controller.signal.aborted || !res.ok) return;
      const data = await res.json();
      setOrders(data.orders || []);
    })();
    return () => controller.abort();
  }, [filter]);

  useEffect(() => {
    if (!drawerOpen) return;
    const controller = new AbortController();
    void (async () => {
      const res = await adminFetch("/api/admin/customers", {
        signal: controller.signal,
      });
      if (controller.signal.aborted || !res.ok) return;
      const data = await res.json();
      setCustomers(data.customers || []);
    })();
    return () => controller.abort();
  }, [drawerOpen]);

  const filtered = useMemo(() => {
    const q = keyword.trim().toLowerCase();
    if (!q) return orders;
    return orders.filter(
      (o) =>
        o.orderNo.toLowerCase().includes(q) ||
        o.customerName.toLowerCase().includes(q) ||
        o.phone.includes(q) ||
        o.productName.toLowerCase().includes(q) ||
        (o.model || "").toLowerCase().includes(q) ||
        (o.companyName || "").toLowerCase().includes(q),
    );
  }, [orders, keyword]);

  function openCreate() {
    setEditingId(null);
    setForm(emptyForm);
    setMessage("");
    setDrawerOpen(true);
  }

  function applyCustomer(customerId: string) {
    if (!customerId) {
      setForm((f) => ({ ...f, customerId: "" }));
      return;
    }
    const customer = customers.find((c) => c.id === customerId);
    if (!customer) return;
    setForm((f) => ({
      ...f,
      customerId,
      customerName: customer.name,
      companyName: customer.companyName || "",
      phone: customer.phone,
    }));
  }

  function startEdit(order: SalesOrder) {
    setEditingId(order.id);
    setForm({
      orderNo: order.orderNo,
      customerId: order.customerId || "",
      customerName: order.customerName,
      companyName: order.companyName || "",
      phone: order.phone,
      productName: order.productName,
      model: order.model || "",
      quantity: String(order.quantity),
      unitPrice: order.unitPrice != null ? String(order.unitPrice) : "",
      amount: order.amount != null ? String(order.amount) : "",
      status: order.status,
      dueDate: toDateInput(order.dueDate),
      remark: order.remark || "",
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
      customerId: form.customerId || null,
      quantity: Number(form.quantity),
      unitPrice: form.unitPrice ? Number(form.unitPrice) : null,
      amount: form.amount ? Number(form.amount) : null,
      dueDate: form.dueDate || null,
    };
    const res = await adminFetch(
      editingId ? `/api/admin/orders/${editingId}` : "/api/admin/orders",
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
          ? "订单已更新"
          : "订单已创建",
    );
    if (!feedback.pending) closeDrawer();
    await reload();
  }

  async function remove(id: string) {
    if (!confirm("确定删除该订单？")) return;
    const res = await adminFetch(`/api/admin/orders/${id}`, {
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

  const columns: DataColumn<SalesOrder>[] = [
    {
      key: "orderNo",
      header: "订单号",
      render: (o) => (
        <span className="font-mono font-medium text-slate-900">
          {o.orderNo}
        </span>
      ),
    },
    {
      key: "customer",
      header: "客户",
      render: (o) => (
        <div>
          <div className="font-medium">{o.customerName}</div>
          <div className="text-xs text-slate-500">
            {o.companyName || o.phone}
          </div>
        </div>
      ),
    },
    {
      key: "product",
      header: "产品 / 型号",
      render: (o) => (
        <div>
          <div>{o.productName}</div>
          {o.model && (
            <div className="font-mono text-xs text-slate-500">{o.model}</div>
          )}
        </div>
      ),
    },
    {
      key: "qty",
      header: "数量",
      className: "text-right",
      cellClassName: "text-right tabular-nums",
      render: (o) => o.quantity.toLocaleString(),
    },
    {
      key: "amount",
      header: "金额",
      className: "text-right",
      cellClassName: "text-right tabular-nums",
      render: (o) => (o.amount != null ? `¥${o.amount}` : "—"),
    },
    {
      key: "status",
      header: "状态",
      render: (o) => (
        <StatusBadge
          status={o.status}
          label={statusLabel(ORDER_STATUS, o.status)}
        />
      ),
    },
    {
      key: "due",
      header: "交期",
      render: (o) =>
        o.dueDate ? new Date(o.dueDate).toLocaleDateString("zh-CN") : "—",
    },
    {
      key: "actions",
      header: "操作",
      className: "text-right",
      cellClassName: "text-right whitespace-nowrap",
      render: (o) => (
        <>
          <TableAction onClick={() => startEdit(o)}>编辑</TableAction>
          <TableAction danger onClick={() => remove(o.id)}>
            删除
          </TableAction>
        </>
      ),
    },
  ];

  return (
    <div>
      <AdminPageHeader
        title="客户订单"
        desc="列表模式：一屏浏览更多订单，点击行或「编辑」在右侧抽屉中修改。"
        actions={
          <button type="button" className={btnPrimary} onClick={openCreate}>
            + 新建订单
          </button>
        }
      />

      <DataTable
        compact
        data={filtered}
        rowKey={(o) => o.id}
        columns={columns}
        onRowClick={startEdit}
        emptyTitle="暂无订单"
        emptyDesc="点击右上角「新建订单」添加"
        toolbar={
          <AdminTableToolbar>
            <div className="flex min-w-[200px] flex-1 flex-wrap items-center gap-2">
              <input
                className={fieldClass + " max-w-xs !py-2 text-sm"}
                placeholder="搜索订单号、客户、型号..."
                value={keyword}
                onChange={(e) => setKeyword(e.target.value)}
              />
              <FilterTabs
                compact
                value={filter}
                onChange={setFilter}
                options={[
                  { value: "all", label: "全部" },
                  ...ORDER_STATUS.map((s) => ({
                    value: s.value,
                    label: s.label,
                  })),
                ]}
              />
            </div>
            <span className="text-xs text-slate-500">{filtered.length} 条</span>
          </AdminTableToolbar>
        }
      />

      <AdminDrawer
        open={drawerOpen}
        onClose={closeDrawer}
        wide
        title={editingId ? "编辑订单" : "新建订单"}
        subtitle="填写客户与产品信息，保存后列表即时刷新"
        footer={
          <div className="flex gap-2">
            <button type="submit" form="order-form" className={btnPrimary}>
              {editingId ? "保存修改" : "创建订单"}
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
        <form id="order-form" onSubmit={onSubmit} className="space-y-3">
          <input
            className={fieldClass}
            required
            placeholder="订单号 *"
            value={form.orderNo}
            onChange={(e) => setForm({ ...form, orderNo: e.target.value })}
          />
          <select
            className={fieldClass}
            value={form.customerId}
            onChange={(e) => applyCustomer(e.target.value)}
          >
            <option value="">从客户档案选择（可选）</option>
            {customers.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
                {c.companyName ? ` · ${c.companyName}` : ""} · {c.phone}
              </option>
            ))}
          </select>
          <div className="grid grid-cols-2 gap-2">
            <input
              className={fieldClass}
              required
              placeholder="客户姓名 *"
              value={form.customerName}
              onChange={(e) =>
                setForm({ ...form, customerName: e.target.value })
              }
            />
            <input
              className={fieldClass}
              required
              placeholder="联系电话 *"
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
            />
          </div>
          <input
            className={fieldClass}
            placeholder="公司名称"
            value={form.companyName}
            onChange={(e) => setForm({ ...form, companyName: e.target.value })}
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
              placeholder="单价（元）"
              value={form.unitPrice}
              onChange={(e) => setForm({ ...form, unitPrice: e.target.value })}
            />
          </div>
          <input
            className={fieldClass}
            placeholder="金额（元）"
            value={form.amount}
            onChange={(e) => setForm({ ...form, amount: e.target.value })}
          />
          <select
            className={fieldClass}
            value={form.status}
            onChange={(e) => setForm({ ...form, status: e.target.value })}
          >
            {ORDER_STATUS.map((s) => (
              <option key={s.value} value={s.value}>
                {s.label}
              </option>
            ))}
          </select>
          <input
            className={fieldClass}
            type="date"
            value={form.dueDate}
            onChange={(e) => setForm({ ...form, dueDate: e.target.value })}
          />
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
