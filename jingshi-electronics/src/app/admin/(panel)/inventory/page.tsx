"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { adminFetch } from "@/lib/admin-client";
import {
  AdminPageHeader,
  btnGhost,
  btnPrimary,
  fieldClass,
} from "@/components/admin/ui";
import {
  AdminTableToolbar,
  DataTable,
  TableAction,
  type DataColumn,
} from "@/components/admin/data-table";
import { AdminDrawer } from "@/components/admin/drawer";
import { getMutationFeedback } from "@/lib/admin-form";

type ProductInfo = {
  id: string;
  name: string;
  model: string;
  category: string;
};

type Item = {
  id: string;
  quantity: number;
  safetyStock: number;
  warehouse: string;
  location?: string | null;
  product: ProductInfo;
};

type StockMove = {
  beforeQty?: number | null;
  afterQty?: number | null;
  id: string;
  type: string;
  quantity: number;
  reason?: string | null;
  operator?: string | null;
  createdAt: string;
  product: { name: string; model: string };
};

const moveLabels: Record<string, string> = {
  in: "入库",
  out: "出库",
  adjust: "盘点",
};

export default function AdminInventoryPage() {
  const [items, setItems] = useState<Item[]>([]);
  const [moves, setMoves] = useState<StockMove[]>([]);
  const params = useSearchParams();
  const [lowOnly, setLowOnly] = useState(params.get("low") === "1");
  const [keyword, setKeyword] = useState("");
  const [message, setMessage] = useState("");

  const [moveDrawer, setMoveDrawer] = useState(false);
  const [metaDrawer, setMetaDrawer] = useState(false);
  const [editingItem, setEditingItem] = useState<Item | null>(null);

  const [productId, setProductId] = useState("");
  const [type, setType] = useState("in");
  const [quantity, setQuantity] = useState("100");
  const [reason, setReason] = useState("");
  const [metaForm, setMetaForm] = useState({
    safetyStock: "0",
    warehouse: "塘厦仓",
    location: "",
  });

  useEffect(() => {
    const controller = new AbortController();
    void (async () => {
      const res = await adminFetch("/api/admin/inventory", {
        signal: controller.signal,
      });
      if (controller.signal.aborted || !res.ok) return;
      const data = await res.json();
      const list = data.items || [];
      setItems(list);
      setMoves(data.moves || []);
      setProductId((prev) => prev || list[0]?.product.id || "");
    })();
    return () => controller.abort();
  }, []);

  async function reload() {
    const res = await adminFetch("/api/admin/inventory");
    if (!res.ok) return;
    const data = await res.json();
    const list = data.items || [];
    setItems(list);
    setMoves(data.moves || []);
    setProductId((prev) => prev || list[0]?.product.id || "");
  }

  const filtered = useMemo(() => {
    const q = keyword.trim().toLowerCase();
    const rows = lowOnly
      ? items.filter((i) => i.quantity <= i.safetyStock)
      : items;
    if (!q) return rows;
    return rows.filter(
      (i) =>
        i.product.name.toLowerCase().includes(q) ||
        i.product.model.toLowerCase().includes(q) ||
        i.warehouse.toLowerCase().includes(q),
    );
  }, [items, keyword, lowOnly]);

  function openMoveDrawer() {
    setMessage("");
    setMoveDrawer(true);
  }

  function openMetaDrawer(item: Item) {
    setEditingItem(item);
    setMetaForm({
      safetyStock: String(item.safetyStock),
      warehouse: item.warehouse,
      location: item.location || "",
    });
    setMessage("");
    setMetaDrawer(true);
  }

  async function onSubmitMove(e: FormEvent) {
    e.preventDefault();
    setMessage("");
    if (!productId) {
      setMessage("请先选择产品");
      return;
    }
    const res = await adminFetch("/api/admin/inventory", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        productId,
        type,
        quantity: Number(quantity),
        reason,
      }),
    });
    const data = await res.json().catch(() => ({}));
    const feedback = getMutationFeedback(res, data);
    if (!feedback.ok) {
      setMessage(feedback.message);
      return;
    }
    setMessage(feedback.pending ? feedback.message : "库存已更新");
    if (!feedback.pending) {
      setMoveDrawer(false);
      setReason("");
    }
    await reload();
  }

  async function saveMeta(e: FormEvent) {
    e.preventDefault();
    if (!editingItem) return;
    setMessage("");
    const p = editingItem.product;
    const res = await adminFetch(`/api/admin/products/${p.id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        safetyStock: Number(metaForm.safetyStock || 0),
        warehouse: metaForm.warehouse,
        location: metaForm.location,
      }),
    });
    const data = await res.json().catch(() => ({}));
    const feedback = getMutationFeedback(res, data);
    if (!feedback.ok) {
      setMessage(feedback.message);
      return;
    }
    setMessage(feedback.pending ? feedback.message : "库存设置已更新");
    if (!feedback.pending) {
      setMetaDrawer(false);
      setEditingItem(null);
    }
    await reload();
  }

  const stockColumns: DataColumn<Item>[] = [
    {
      key: "model",
      header: "型号",
      render: (i) => (
        <span className="font-mono font-medium">{i.product.model}</span>
      ),
    },
    {
      key: "name",
      header: "产品名称",
      render: (i) => i.product.name,
    },
    {
      key: "warehouse",
      header: "仓库",
      render: (i) => (
        <div>
          <div>{i.warehouse}</div>
          {i.location && (
            <div className="text-xs text-slate-500">{i.location}</div>
          )}
        </div>
      ),
    },
    {
      key: "qty",
      header: "现库存",
      className: "text-right",
      cellClassName: "text-right font-semibold tabular-nums",
      render: (i) => i.quantity.toLocaleString(),
    },
    {
      key: "safety",
      header: "安全库存",
      className: "text-right",
      cellClassName: "text-right tabular-nums text-slate-600",
      render: (i) => i.safetyStock.toLocaleString(),
    },
    {
      key: "status",
      header: "状态",
      render: (i) => {
        const low = i.quantity <= i.safetyStock;
        return low ? (
          <span className="text-xs font-medium text-red-600">需补货</span>
        ) : (
          <span className="text-xs font-medium text-emerald-600">正常</span>
        );
      },
    },
    {
      key: "actions",
      header: "操作",
      className: "text-right",
      cellClassName: "text-right",
      render: (i) => (
        <>
          <TableAction onClick={() => openMetaDrawer(i)}>设置</TableAction>
          <TableAction
            onClick={() => {
              setProductId(i.product.id);
              openMoveDrawer();
            }}
          >
            出入库
          </TableAction>
        </>
      ),
    },
  ];

  const moveColumns: DataColumn<StockMove>[] = [
    {
      key: "time",
      header: "时间",
      render: (m) => (
        <span className="whitespace-nowrap text-xs">
          {new Date(m.createdAt).toLocaleString("zh-CN")}
        </span>
      ),
    },
    {
      key: "model",
      header: "型号",
      render: (m) => (
        <span className="font-mono text-xs">{m.product.model}</span>
      ),
    },
    {
      key: "type",
      header: "类型",
      render: (m) => moveLabels[m.type] || m.type,
    },
    {
      key: "qty",
      header: "数量",
      className: "text-right",
      cellClassName: "text-right font-medium tabular-nums",
      render: (m) => (
        <>
          {m.quantity.toLocaleString()}
          {m.beforeQty != null && m.afterQty != null && (
            <div className="text-xs text-slate-500">
              {m.beforeQty.toLocaleString()} → {m.afterQty.toLocaleString()}
            </div>
          )}
        </>
      ),
    },
    {
      key: "reason",
      header: "备注",
      render: (m) => <span className="text-slate-600">{m.reason || "—"}</span>,
    },
    {
      key: "operator",
      header: "操作人",
      render: (m) => m.operator || "—",
    },
  ];

  return (
    <div>
      <AdminPageHeader
        title="库存管理"
        desc="表格查看全部库存，工具栏登记出入库；低库存行会以红色标注。"
        actions={
          <button type="button" className={btnPrimary} onClick={openMoveDrawer}>
            + 出入库登记
          </button>
        }
      />

      {message && !moveDrawer && !metaDrawer && (
        <div className="mb-4 rounded-lg bg-brand/10 px-4 py-2 text-sm text-brand">
          {message}
        </div>
      )}

      <DataTable
        compact
        data={filtered}
        rowKey={(i) => i.id}
        columns={stockColumns}
        onRowClick={openMetaDrawer}
        emptyTitle={lowOnly ? "没有匹配的低库存产品" : "暂无库存"}
        emptyDesc={
          keyword || lowOnly
            ? "调整搜索条件或筛选范围"
            : "请先在产品管理中添加产品"
        }
        toolbar={
          <AdminTableToolbar>
            <input
              className={fieldClass + " max-w-xs !py-2 text-sm"}
              placeholder="搜索型号、名称、仓库..."
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
            />
            <label className="flex cursor-pointer items-center gap-2 text-sm text-slate-600">
              <input
                type="checkbox"
                className="size-4"
                checked={lowOnly}
                onChange={(e) => setLowOnly(e.target.checked)}
              />
              仅看低库存
            </label>
            <span className="ml-auto text-xs text-slate-500">
              {filtered.length} 个 SKU
            </span>
          </AdminTableToolbar>
        }
      />

      <div className="mt-6">
        <h2 className="mb-3 text-sm font-semibold text-slate-700">
          最近出入库记录
        </h2>
        <DataTable
          compact
          pageSize={10}
          data={moves}
          rowKey={(m) => m.id}
          columns={moveColumns}
          emptyTitle="暂无出入库记录"
          emptyDesc="登记出入库后会显示在这里"
        />
      </div>

      <AdminDrawer
        open={moveDrawer}
        onClose={() => setMoveDrawer(false)}
        title="出入库登记"
        subtitle="选择产品与数量，提交后更新库存"
        footer={
          <div className="flex gap-2">
            <button type="submit" form="move-form" className={btnPrimary}>
              提交
            </button>
            <button
              type="button"
              className={btnGhost}
              onClick={() => setMoveDrawer(false)}
            >
              取消
            </button>
          </div>
        }
      >
        <form id="move-form" onSubmit={onSubmitMove} className="space-y-3">
          <select
            className={fieldClass}
            value={productId}
            onChange={(e) => setProductId(e.target.value)}
          >
            {items.length === 0 && <option value="">暂无产品</option>}
            {items.map((item) => (
              <option key={item.product.id} value={item.product.id}>
                {item.product.model} · {item.product.name}
              </option>
            ))}
          </select>
          <select
            className={fieldClass}
            value={type}
            onChange={(e) => setType(e.target.value)}
          >
            <option value="in">入库</option>
            <option value="out">出库</option>
            <option value="adjust">盘点调整为</option>
          </select>
          <input
            className={fieldClass}
            required
            type="number"
            min={type === "adjust" ? 0 : 1}
            step={1}
            max={2147483647}
            aria-label={type === "adjust" ? "盘点后库存" : "出入库数量"}
            value={quantity}
            onChange={(e) => setQuantity(e.target.value)}
            placeholder="数量"
          />
          <input
            className={fieldClass}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="原因备注"
          />
          {message && moveDrawer && (
            <div className="text-sm text-brand">{message}</div>
          )}
        </form>
      </AdminDrawer>

      <AdminDrawer
        open={metaDrawer}
        onClose={() => {
          setMetaDrawer(false);
          setEditingItem(null);
        }}
        title="库存设置"
        subtitle={editingItem?.product.model}
        footer={
          <div className="flex gap-2">
            <button type="submit" form="meta-form" className={btnPrimary}>
              保存
            </button>
            <button
              type="button"
              className={btnGhost}
              onClick={() => setMetaDrawer(false)}
            >
              取消
            </button>
          </div>
        }
      >
        {editingItem && (
          <form id="meta-form" onSubmit={saveMeta} className="space-y-3">
            <div className="rounded-lg bg-slate-50 p-3 text-sm">
              <div className="font-medium">{editingItem.product.name}</div>
              <div className="mt-1 text-slate-500">
                当前库存：{editingItem.quantity.toLocaleString()} pcs
              </div>
            </div>
            <input
              className={fieldClass}
              placeholder="安全库存"
              value={metaForm.safetyStock}
              onChange={(e) =>
                setMetaForm({ ...metaForm, safetyStock: e.target.value })
              }
            />
            <input
              className={fieldClass}
              placeholder="仓库"
              value={metaForm.warehouse}
              onChange={(e) =>
                setMetaForm({ ...metaForm, warehouse: e.target.value })
              }
            />
            <input
              className={fieldClass}
              placeholder="库位"
              value={metaForm.location}
              onChange={(e) =>
                setMetaForm({ ...metaForm, location: e.target.value })
              }
            />
            {message && metaDrawer && (
              <div className="text-sm text-brand">{message}</div>
            )}
          </form>
        )}
      </AdminDrawer>
    </div>
  );
}
