"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";
import { adminFetch } from "@/lib/admin-client";
import {
  AdminPageHeader,
  btnGhost,
  btnPrimary,
  btnDanger,
  fieldClass,
} from "@/components/admin/ui";
import {
  AdminTableToolbar,
  DataTable,
  TableAction,
  filterByKeyword,
  type DataColumn,
} from "@/components/admin/data-table";
import { AdminDrawer } from "@/components/admin/drawer";
import { getMutationFeedback } from "@/lib/admin-form";

type Customer = {
  id: string;
  name: string;
  companyName?: string | null;
  phone: string;
  email?: string | null;
  remark?: string | null;
  createdAt: string;
  _count?: { salesOrders: number; inquiries: number };
};

const emptyForm = {
  name: "",
  companyName: "",
  phone: "",
  email: "",
  remark: "",
};

export default function AdminCustomersPage() {
  const [items, setItems] = useState<Customer[]>([]);
  const [q, setQ] = useState("");
  const [form, setForm] = useState(emptyForm);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);

  async function reload(keyword = q) {
    const res = await adminFetch(
      `/api/admin/customers?q=${encodeURIComponent(keyword)}`,
    );
    if (!res.ok) return;
    const data = await res.json();
    setItems(data.customers || []);
  }

  useEffect(() => {
    const controller = new AbortController();
    void (async () => {
      const res = await adminFetch("/api/admin/customers", {
        signal: controller.signal,
      });
      if (controller.signal.aborted || !res.ok) return;
      const data = await res.json();
      setItems(data.customers || []);
    })();
    return () => controller.abort();
  }, []);

  function openCreate() {
    setEditingId(null);
    setForm(emptyForm);
    setMessage("");
    setDrawerOpen(true);
  }

  function startEdit(c: Customer) {
    setEditingId(c.id);
    setForm({
      name: c.name,
      companyName: c.companyName || "",
      phone: c.phone,
      email: c.email || "",
      remark: c.remark || "",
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
    setLoading(true);
    setMessage("");
    const res = await adminFetch(
      editingId ? `/api/admin/customers/${editingId}` : "/api/admin/customers",
      {
        method: editingId ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      },
    );
    const data = await res.json().catch(() => ({}));
    setLoading(false);
    const feedback = getMutationFeedback(res, data);
    if (!feedback.ok) {
      setMessage(feedback.message);
      return;
    }
    setMessage(
      feedback.pending
        ? feedback.message
        : editingId
          ? "客户已更新"
          : "客户已创建",
    );
    if (!feedback.pending) closeDrawer();
    await reload();
  }

  async function remove(id: string) {
    if (!confirm("确定删除该客户？")) return;
    const res = await adminFetch(`/api/admin/customers/${id}`, {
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

  const filtered = useMemo(
    () =>
      filterByKeyword(items, q, (c) => [
        c.name,
        c.phone,
        c.companyName,
        c.email,
        c.remark,
      ]),
    [items, q],
  );

  const columns: DataColumn<Customer>[] = [
    {
      key: "name",
      header: "客户",
      render: (c) => (
        <div>
          <div className="font-medium">{c.name}</div>
          {c.companyName && (
            <div className="text-xs text-slate-500">{c.companyName}</div>
          )}
        </div>
      ),
    },
    { key: "phone", header: "电话", render: (c) => c.phone },
    {
      key: "email",
      header: "邮箱",
      render: (c) => c.email || "—",
    },
    {
      key: "count",
      header: "订单/询价",
      className: "text-right",
      cellClassName: "text-right tabular-nums text-xs text-slate-600",
      render: (c) =>
        c._count ? `${c._count.salesOrders} / ${c._count.inquiries}` : "—",
    },
    {
      key: "actions",
      header: "操作",
      className: "text-right",
      cellClassName: "text-right",
      render: (c) => (
        <>
          <TableAction onClick={() => startEdit(c)}>编辑</TableAction>
          <TableAction danger onClick={() => remove(c.id)}>
            删除
          </TableAction>
        </>
      ),
    },
  ];

  return (
    <div>
      <AdminPageHeader
        title="客户档案"
        desc="表格浏览客户，抽屉中编辑详情。"
        actions={
          <button type="button" className={btnPrimary} onClick={openCreate}>
            + 新增客户
          </button>
        }
      />

      <DataTable
        compact
        data={filtered}
        rowKey={(c) => c.id}
        columns={columns}
        onRowClick={startEdit}
        emptyTitle="暂无客户"
        emptyDesc="可从询价转单自动创建，或手动新增"
        toolbar={
          <AdminTableToolbar>
            <input
              className={fieldClass + " max-w-xs !py-2 text-sm"}
              placeholder="搜索姓名、电话、公司"
              value={q}
              onChange={(e) => setQ(e.target.value)}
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
        title={editingId ? "编辑客户" : "新增客户"}
        footer={
          <div className="flex gap-2">
            <button
              type="submit"
              form="customer-form"
              className={btnPrimary}
              disabled={loading}
            >
              {loading ? "保存中..." : "保存"}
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
        <form id="customer-form" onSubmit={onSubmit} className="space-y-3">
          <input
            className={fieldClass}
            placeholder="客户姓名 *"
            required
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
          />
          <input
            className={fieldClass}
            placeholder="公司名称"
            value={form.companyName}
            onChange={(e) => setForm({ ...form, companyName: e.target.value })}
          />
          <input
            className={fieldClass}
            placeholder="电话 *"
            required
            value={form.phone}
            onChange={(e) => setForm({ ...form, phone: e.target.value })}
          />
          <input
            className={fieldClass}
            placeholder="邮箱"
            value={form.email}
            onChange={(e) => setForm({ ...form, email: e.target.value })}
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
