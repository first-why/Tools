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
  filterByKeyword,
  type DataColumn,
} from "@/components/admin/data-table";
import { AdminDrawer } from "@/components/admin/drawer";
import {
  parseFeatures,
  parseSpecsLines,
} from "@/components/admin/productHelpers";
import { getMutationFeedback } from "@/lib/admin-form";

type Product = {
  id: string;
  name: string;
  model: string;
  category: string;
  packageType?: string | null;
  highlight?: string | null;
  description?: string | null;
  specsJson: string;
  featuresJson: string;
  imageUrl?: string | null;
  docFile?: string | null;
  published: boolean;
  sortOrder: number;
  inventory?: {
    quantity: number;
    safetyStock: number;
    warehouse: string;
    location?: string | null;
  } | null;
};

const emptyForm = {
  name: "",
  model: "",
  category: "电源管理IC",
  packageType: "",
  highlight: "",
  description: "",
  specsText: "",
  featuresText: "",
  published: true,
  quantity: "0",
  safetyStock: "0",
  warehouse: "塘厦仓",
  location: "",
};

export default function AdminProductsPage() {
  const [products, setProducts] = useState<Product[]>([]);
  const [q, setQ] = useState("");
  const [pubFilter, setPubFilter] = useState("all");
  const [form, setForm] = useState(emptyForm);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);
  const [uploading, setUploading] = useState<"image" | "doc" | null>(null);

  async function load(keyword = q) {
    const res = await adminFetch(
      `/api/admin/products?q=${encodeURIComponent(keyword)}`,
    );
    if (!res.ok) return;
    const data = await res.json();
    setProducts(data.products || []);
  }

  useEffect(() => {
    const controller = new AbortController();
    void (async () => {
      const res = await adminFetch("/api/admin/products", {
        signal: controller.signal,
      });
      if (controller.signal.aborted || !res.ok) return;
      const data = await res.json();
      setProducts(data.products || []);
    })();
    return () => controller.abort();
  }, []);

  function productToForm(p: Product) {
    let specsText = "";
    let featuresText = "";
    try {
      const specs = JSON.parse(p.specsJson || "[]");
      specsText = Array.isArray(specs)
        ? specs
            .map(
              (s: { label: string; value: string }) => `${s.label}:${s.value}`,
            )
            .join("\n")
        : "";
    } catch {
      specsText = "";
    }
    try {
      const features = JSON.parse(p.featuresJson || "[]");
      featuresText = Array.isArray(features) ? features.join("\n") : "";
    } catch {
      featuresText = "";
    }
    return {
      name: p.name,
      model: p.model,
      category: p.category,
      packageType: p.packageType || "",
      highlight: p.highlight || "",
      description: p.description || "",
      specsText,
      featuresText,
      published: p.published,
      quantity: String(p.inventory?.quantity ?? 0),
      safetyStock: String(p.inventory?.safetyStock ?? 0),
      warehouse: p.inventory?.warehouse || "塘厦仓",
      location: p.inventory?.location || "",
    };
  }

  function openCreate() {
    setEditingId(null);
    setForm(emptyForm);
    setMessage("");
    setDrawerOpen(true);
  }

  function startEdit(p: Product) {
    setEditingId(p.id);
    setForm(productToForm(p));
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
    const payload = {
      name: form.name,
      model: form.model,
      category: form.category,
      packageType: form.packageType,
      highlight: form.highlight,
      description: form.description,
      specs: parseSpecsLines(form.specsText),
      features: parseFeatures(form.featuresText),
      published: form.published,
      quantity: Number(form.quantity || 0),
      safetyStock: Number(form.safetyStock || 0),
      warehouse: form.warehouse,
      location: form.location,
    };

    const res = await adminFetch(
      editingId ? `/api/admin/products/${editingId}` : "/api/admin/products",
      {
        method: editingId ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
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
          ? "产品已更新"
          : "产品已创建（官网可见）",
    );
    if (!feedback.pending) closeDrawer();
    await load();
  }

  async function uploadFile(kind: "image" | "doc", file: File) {
    if (!editingId) return;
    setUploading(kind);
    setMessage("");
    const fd = new FormData();
    fd.set("kind", kind);
    fd.set("file", file);
    const res = await adminFetch(`/api/admin/products/${editingId}/upload`, {
      method: "POST",
      body: fd,
    });
    setUploading(null);
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      setMessage(data.error || "上传失败");
      return;
    }
    setMessage(kind === "image" ? "产品图片已更新" : "规格资料已上传");
    await load();
    if (data.product) {
      setForm(productToForm(data.product));
    }
  }

  async function remove(id: string) {
    if (!confirm("确定删除该产品？库存与相关记录会一并处理。")) return;
    const res = await adminFetch(`/api/admin/products/${id}`, {
      method: "DELETE",
    });
    const data = await res.json().catch(() => ({}));
    const feedback = getMutationFeedback(res, data);
    setMessage(
      feedback.ok
        ? feedback.pending
          ? feedback.message
          : "产品已删除"
        : feedback.message,
    );
    if (feedback.ok && !feedback.pending) {
      if (editingId === id) closeDrawer();
      await load();
    }
  }

  const filtered = useMemo(() => {
    let rows = products;
    if (pubFilter === "published") rows = rows.filter((p) => p.published);
    else if (pubFilter === "draft") rows = rows.filter((p) => !p.published);
    return filterByKeyword(rows, q, (p) => [
      p.name,
      p.model,
      p.category,
      p.packageType,
      p.highlight,
    ]);
  }, [products, pubFilter, q]);

  const columns: DataColumn<Product>[] = [
    {
      key: "name",
      header: "产品",
      render: (p) => (
        <div>
          <div className="font-medium">{p.name}</div>
          <div className="font-mono text-xs text-slate-500">{p.model}</div>
        </div>
      ),
    },
    { key: "category", header: "分类", render: (p) => p.category },
    {
      key: "stock",
      header: "库存",
      className: "text-right",
      cellClassName: "text-right tabular-nums",
      render: (p) => {
        const qty = p.inventory?.quantity ?? 0;
        const safety = p.inventory?.safetyStock ?? 0;
        const lowStock = safety > 0 && qty <= safety;
        return (
          <span className={lowStock ? "text-red-600 font-medium" : ""}>
            {qty}
            {lowStock && <span className="ml-1 text-xs">低</span>}
          </span>
        );
      },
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
        title="产品管理"
        desc="新增或编辑产品后，官网产品中心会自动同步展示（已发布状态）。"
        actions={
          <button type="button" className={btnPrimary} onClick={openCreate}>
            + 新增产品
          </button>
        }
      />

      <DataTable
        compact
        data={filtered}
        rowKey={(p) => p.id}
        columns={columns}
        onRowClick={startEdit}
        emptyTitle="暂无产品"
        emptyDesc={q ? "未找到匹配的产品" : "点击右上角新增产品"}
        toolbar={
          <AdminTableToolbar>
            <div className="flex flex-1 flex-wrap items-center gap-2">
              <input
                className={fieldClass + " max-w-xs !py-2 text-sm"}
                placeholder="搜索名称/型号/分类"
                value={q}
                onChange={(e) => setQ(e.target.value)}
              />
            </div>
            <FilterTabs
              compact
              value={pubFilter}
              onChange={setPubFilter}
              options={[
                { value: "all", label: "全部" },
                { value: "published", label: "已发布" },
                { value: "draft", label: "草稿" },
              ]}
            />
            <span className="text-xs text-slate-500">{filtered.length} 条</span>
          </AdminTableToolbar>
        }
      />

      <AdminDrawer
        open={drawerOpen}
        onClose={closeDrawer}
        wide
        title={editingId ? "编辑产品" : "新增产品"}
        footer={
          <div className="flex gap-2">
            <button
              type="submit"
              form="product-form"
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
        <form id="product-form" onSubmit={onSubmit} className="space-y-3">
          <input
            className={fieldClass}
            placeholder="产品名称 *"
            required
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
          />
          <input
            className={fieldClass}
            placeholder="型号 *"
            required
            value={form.model}
            onChange={(e) => setForm({ ...form, model: e.target.value })}
          />
          <input
            className={fieldClass}
            placeholder="分类 *"
            required
            value={form.category}
            onChange={(e) => setForm({ ...form, category: e.target.value })}
          />
          <input
            className={fieldClass}
            placeholder="封装"
            value={form.packageType}
            onChange={(e) => setForm({ ...form, packageType: e.target.value })}
          />
          <input
            className={fieldClass}
            placeholder="一句话卖点"
            value={form.highlight}
            onChange={(e) => setForm({ ...form, highlight: e.target.value })}
          />
          <textarea
            className={fieldClass}
            rows={2}
            placeholder="详细描述"
            value={form.description}
            onChange={(e) => setForm({ ...form, description: e.target.value })}
          />
          <textarea
            className={fieldClass}
            rows={3}
            placeholder={"参数，每行一项，格式：标签:值\n例如：工作电压:5V"}
            value={form.specsText}
            onChange={(e) => setForm({ ...form, specsText: e.target.value })}
          />
          <textarea
            className={fieldClass}
            rows={3}
            placeholder="特点，每行一项"
            value={form.featuresText}
            onChange={(e) => setForm({ ...form, featuresText: e.target.value })}
          />
          {!editingId && (
            <div className="grid grid-cols-2 gap-2">
              <input
                className={fieldClass}
                placeholder="初始库存"
                value={form.quantity}
                onChange={(e) => setForm({ ...form, quantity: e.target.value })}
              />
              <input
                className={fieldClass}
                placeholder="安全库存"
                value={form.safetyStock}
                onChange={(e) =>
                  setForm({ ...form, safetyStock: e.target.value })
                }
              />
            </div>
          )}
          {editingId && (
            <input
              className={fieldClass}
              placeholder="安全库存"
              value={form.safetyStock}
              onChange={(e) =>
                setForm({ ...form, safetyStock: e.target.value })
              }
            />
          )}
          {editingId && (
            <div className="space-y-2 rounded-xl border border-dashed border-slate-200 p-3 text-sm">
              <div className="font-medium text-slate-700">
                产品资料（管理员可直接上传）
              </div>
              <label className="flex cursor-pointer items-center gap-2">
                <span className={btnGhost + " pointer-events-none"}>
                  {uploading === "image" ? "上传中..." : "上传封面图"}
                </span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/gif"
                  className="hidden"
                  disabled={uploading !== null}
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) void uploadFile("image", f);
                    e.target.value = "";
                  }}
                />
              </label>
              <label className="flex cursor-pointer items-center gap-2">
                <span className={btnGhost + " pointer-events-none"}>
                  {uploading === "doc" ? "上传中..." : "上传 PDF/规格书"}
                </span>
                <input
                  type="file"
                  accept=".pdf,.txt,.doc,.docx"
                  className="hidden"
                  disabled={uploading !== null}
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) void uploadFile("doc", f);
                    e.target.value = "";
                  }}
                />
              </label>
              <p className="text-xs text-slate-500">
                上传后官网产品页会显示真实图片，访客登录后可下载 PDF。
              </p>
            </div>
          )}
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
