"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";
import { adminFetch } from "@/lib/admin-client";
import {
  AdminPageHeader,
  btnGhost,
  btnPrimary,
  btnDanger,
  fieldClass,
  StatusBadge,
} from "@/components/admin/ui";
import {
  AdminTableToolbar,
  DataTable,
  TableAction,
  filterByKeyword,
  type DataColumn,
} from "@/components/admin/data-table";
import { AdminDrawer } from "@/components/admin/drawer";
import { PRODUCTION_STATUS, statusLabel } from "@/lib/utils";
import { getMutationFeedback, toDateInput } from "@/lib/admin-form";

type ProductionOrder = {
  id: string;
  batchNo: string;
  productName: string;
  model?: string | null;
  quantity: number;
  completed: number;
  status: string;
  dueDate?: string | null;
  remark?: string | null;
};

const emptyForm = {
  batchNo: "",
  productName: "",
  model: "",
  quantity: "1000",
  completed: "0",
  status: "planned",
  dueDate: "",
  remark: "",
};

export default function AdminProductionPage() {
  const [orders, setOrders] = useState<ProductionOrder[]>([]);
  const [form, setForm] = useState(emptyForm);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [message, setMessage] = useState("");
  const [keyword, setKeyword] = useState("");

  const filtered = useMemo(
    () =>
      filterByKeyword(orders, keyword, (o) => [
        o.batchNo,
        o.productName,
        o.model,
        o.remark,
      ]),
    [orders, keyword],
  );

  useEffect(() => {
    const controller = new AbortController();
    void (async () => {
      const res = await adminFetch("/api/admin/production", {
        signal: controller.signal,
      });
      if (controller.signal.aborted || !res.ok) return;
      const data = await res.json();
      setOrders(data.orders || []);
    })();
    return () => controller.abort();
  }, []);

  async function reload() {
    const res = await adminFetch("/api/admin/production");
    if (!res.ok) return;
    const data = await res.json();
    setOrders(data.orders || []);
  }

  function openCreate() {
    setEditingId(null);
    setForm(emptyForm);
    setMessage("");
    setDrawerOpen(true);
  }

  function startEdit(order: ProductionOrder) {
    setEditingId(order.id);
    setForm({
      batchNo: order.batchNo,
      productName: order.productName,
      model: order.model || "",
      quantity: String(order.quantity),
      completed: String(order.completed),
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
      quantity: Number(form.quantity),
      completed: Number(form.completed),
      dueDate: form.dueDate || null,
    };
    const res = await adminFetch(
      editingId
        ? `/api/admin/production/${editingId}`
        : "/api/admin/production",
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
          ? "生产单已更新"
          : "生产单已创建",
    );
    if (!feedback.pending) closeDrawer();
    await reload();
  }

  async function remove(id: string) {
    if (!confirm("确定删除该生产单？")) return;
    const res = await adminFetch(`/api/admin/production/${id}`, {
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

  const columns: DataColumn<ProductionOrder>[] = [
    {
      key: "batch",
      header: "批次号",
      render: (o) => <span className="font-mono font-medium">{o.batchNo}</span>,
    },
    {
      key: "product",
      header: "产品",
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
      key: "progress",
      header: "进度",
      className: "text-right",
      cellClassName: "text-right tabular-nums",
      render: (o) => `${o.completed}/${o.quantity}`,
    },
    {
      key: "due",
      header: "交期",
      render: (o) =>
        o.dueDate ? new Date(o.dueDate).toLocaleDateString("zh-CN") : "—",
    },
    {
      key: "status",
      header: "状态",
      render: (o) => (
        <StatusBadge
          status={o.status}
          label={statusLabel(PRODUCTION_STATUS, o.status)}
        />
      ),
    },
    {
      key: "actions",
      header: "操作",
      className: "text-right",
      cellClassName: "text-right",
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
        title="生产管理"
        desc="表格跟踪生产批次与完成进度。"
        actions={
          <button type="button" className={btnPrimary} onClick={openCreate}>
            + 新建生产单
          </button>
        }
      />

      <DataTable
        compact
        data={filtered}
        rowKey={(o) => o.id}
        columns={columns}
        onRowClick={startEdit}
        emptyTitle="暂无生产单"
        emptyDesc={keyword ? "未找到匹配生产单" : "点击右上角新建"}
        toolbar={
          <AdminTableToolbar>
            <input
              className={fieldClass + " max-w-xs !py-2 text-sm"}
              placeholder="搜索批次号、产品、型号..."
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
            />
            <span className="text-xs text-slate-500">{filtered.length} 条</span>
          </AdminTableToolbar>
        }
      />

      <AdminDrawer
        open={drawerOpen}
        onClose={closeDrawer}
        wide
        title={editingId ? "编辑生产单" : "新建生产单"}
        footer={
          <div className="flex gap-2">
            <button type="submit" form="production-form" className={btnPrimary}>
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
        <form id="production-form" onSubmit={onSubmit} className="space-y-3">
          <input
            className={fieldClass}
            required
            placeholder="批次号 *"
            value={form.batchNo}
            onChange={(e) => setForm({ ...form, batchNo: e.target.value })}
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
              placeholder="计划数量"
              value={form.quantity}
              onChange={(e) => setForm({ ...form, quantity: e.target.value })}
            />
            <input
              className={fieldClass}
              placeholder="已完成"
              value={form.completed}
              onChange={(e) => setForm({ ...form, completed: e.target.value })}
            />
          </div>
          <select
            className={fieldClass}
            value={form.status}
            onChange={(e) => setForm({ ...form, status: e.target.value })}
          >
            {PRODUCTION_STATUS.map((s) => (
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
