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
import { getMutationFeedback } from "@/lib/admin-form";
import { normalizeWebsiteUrl, websiteHost } from "@/lib/utils";

type Partner = {
  id: string;
  name: string;
  nameCn: string;
  website?: string | null;
  remark?: string | null;
  published: boolean;
};

const emptyForm = {
  name: "",
  nameCn: "",
  website: "",
  remark: "",
  published: true,
};

export default function AdminPartnersPage() {
  const [partners, setPartners] = useState<Partner[]>([]);
  const [form, setForm] = useState(emptyForm);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [message, setMessage] = useState("");
  const [keyword, setKeyword] = useState("");

  const filtered = useMemo(
    () =>
      filterByKeyword(partners, keyword, (p) => [
        p.name,
        p.nameCn,
        p.website,
        p.remark,
      ]),
    [partners, keyword],
  );

  useEffect(() => {
    const controller = new AbortController();
    void (async () => {
      const res = await adminFetch("/api/admin/partners", {
        signal: controller.signal,
      });
      if (controller.signal.aborted || !res.ok) return;
      const data = await res.json();
      setPartners(data.partners || []);
    })();
    return () => controller.abort();
  }, []);

  async function reload() {
    const res = await adminFetch("/api/admin/partners");
    if (!res.ok) return;
    const data = await res.json();
    setPartners(data.partners || []);
  }

  function openCreate() {
    setEditingId(null);
    setForm(emptyForm);
    setMessage("");
    setDrawerOpen(true);
  }

  function startEdit(partner: Partner) {
    setEditingId(partner.id);
    setForm({
      name: partner.name,
      nameCn: partner.nameCn,
      website: partner.website || "",
      remark: partner.remark || "",
      published: partner.published,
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
    const res = await adminFetch(
      editingId ? `/api/admin/partners/${editingId}` : "/api/admin/partners",
      {
        method: editingId ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: form.name,
          nameCn: form.nameCn,
          website: form.website || null,
          remark: form.remark || null,
          published: form.published,
        }),
      },
    );
    const data = await res.json().catch(() => ({}));
    const feedback = getMutationFeedback(res, data);
    if (!feedback.ok) {
      setMessage(feedback.message);
      return;
    }
    setMessage(
      feedback.pending ? feedback.message : editingId ? "品牌已更新" : "已添加",
    );
    if (!feedback.pending) closeDrawer();
    await reload();
  }

  async function remove(id: string) {
    if (!confirm("确定删除该品牌？")) return;
    const res = await adminFetch(`/api/admin/partners/${id}`, {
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

  const columns: DataColumn<Partner>[] = [
    {
      key: "name",
      header: "英文名",
      render: (p) => <span className="font-medium">{p.name}</span>,
    },
    { key: "nameCn", header: "中文名", render: (p) => p.nameCn },
    {
      key: "website",
      header: "官网",
      render: (p) =>
        p.website ? (
          <a
            href={normalizeWebsiteUrl(p.website) || "#"}
            target="_blank"
            rel="noopener noreferrer"
            className="text-xs text-brand hover:underline"
            onClick={(e) => e.stopPropagation()}
          >
            {websiteHost(p.website)}
          </a>
        ) : (
          "—"
        ),
    },
    {
      key: "status",
      header: "发布",
      render: (p) => (
        <StatusBadge
          status={p.published ? "completed" : "cancelled"}
          label={p.published ? "已发布" : "草稿"}
        />
      ),
    },
    {
      key: "actions",
      header: "操作",
      className: "text-right",
      cellClassName: "text-right",
      render: (p) => (
        <>
          <TableAction onClick={() => startEdit(p)}>编辑</TableAction>
          <TableAction danger onClick={() => remove(p.id)}>
            删除
          </TableAction>
        </>
      ),
    },
  ];

  return (
    <div>
      <AdminPageHeader
        title="合作品牌"
        desc="维护后同步到官网合作伙伴页面。"
        actions={
          <button type="button" className={btnPrimary} onClick={openCreate}>
            + 新增品牌
          </button>
        }
      />

      <DataTable
        compact
        data={filtered}
        rowKey={(p) => p.id}
        columns={columns}
        onRowClick={startEdit}
        emptyTitle="暂无合作品牌"
        emptyDesc={keyword ? "未找到匹配品牌" : "点击右上角新增"}
        toolbar={
          <AdminTableToolbar>
            <input
              className={fieldClass + " max-w-xs !py-2 text-sm"}
              placeholder="搜索中英文名、官网..."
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
        title={editingId ? "编辑品牌" : "新增品牌"}
        footer={
          <div className="flex gap-2">
            <button type="submit" form="partner-form" className={btnPrimary}>
              保存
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
        <form id="partner-form" onSubmit={onSubmit} className="space-y-3">
          <input
            className={fieldClass}
            required
            placeholder="英文名 *"
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
          />
          <input
            className={fieldClass}
            required
            placeholder="中文名 *"
            value={form.nameCn}
            onChange={(e) => setForm({ ...form, nameCn: e.target.value })}
          />
          <input
            className={fieldClass}
            type="url"
            placeholder="官网链接"
            value={form.website}
            onChange={(e) => setForm({ ...form, website: e.target.value })}
          />
          <textarea
            className={fieldClass}
            rows={2}
            placeholder="备注"
            value={form.remark}
            onChange={(e) => setForm({ ...form, remark: e.target.value })}
          />
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={form.published}
              onChange={(e) =>
                setForm({ ...form, published: e.target.checked })
              }
            />
            发布到官网
          </label>
          {message && <div className="text-sm text-brand">{message}</div>}
        </form>
      </AdminDrawer>
    </div>
  );
}
