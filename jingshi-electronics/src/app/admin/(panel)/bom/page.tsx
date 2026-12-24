"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { toCsv } from "@/lib/csv-export";
import { adminFetch } from "@/lib/admin-client";
import {
  AdminCard,
  AdminPageHeader,
  btnPrimary,
  btnGhost,
  fieldClass,
  StatusBadge,
} from "@/components/admin/ui";
import {
  AdminTableToolbar,
  DataTable,
  filterByKeyword,
  type DataColumn,
} from "@/components/admin/data-table";

type BomItem = {
  lineNo: number;
  model: string;
  quantity: number;
  matched: {
    id: string;
    name: string;
    model: string;
    stock: number;
  } | null;
  shortage: number;
  candidates: string[];
  ok: boolean;
};

type BomResult = {
  items: BomItem[];
  summary: { total: number; matched: number; shortage: number };
};

export default function AdminBomPage() {
  const [text, setText] = useState("");
  const [result, setResult] = useState<BomResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [keyword, setKeyword] = useState("");

  const filteredItems = useMemo(
    () =>
      filterByKeyword(result?.items || [], keyword, (i) => [
        i.model,
        i.matched?.name,
        i.matched?.model,
      ]),
    [result, keyword],
  );

  async function match() {
    setLoading(true);
    setMessage("");
    try {
      const res = await adminFetch("/api/admin/bom", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text }),
      });
      setLoading(false);
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setMessage(data.error || "配单失败");
        return;
      }
      setKeyword("");
      setResult(data);
    } catch {
      setMessage("无法完成配单，请检查网络后再试");
    } finally {
      setLoading(false);
    }
  }

  function exportResult() {
    if (!result) return;
    const rows = [
      [
        "行号",
        "需求型号",
        "需求数量",
        "匹配产品",
        "本行可用库存",
        "缺口",
        "状态",
      ],
      ...result.items.map((i) => [
        String(i.lineNo),
        i.model,
        String(i.quantity),
        i.matched?.name || i.candidates.join(" / "),
        i.matched ? String(i.matched.stock) : "",
        String(i.shortage),
        i.ok
          ? "充足"
          : i.matched
            ? "缺货"
            : i.candidates.length
              ? "需核对"
              : "未匹配",
      ]),
    ];
    const csv = toCsv(rows);
    const blob = new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `bom-match-${Date.now()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  const columns: DataColumn<BomItem>[] = [
    {
      key: "lineNo",
      header: "#",
      className: "w-12",
      render: (i) => i.lineNo,
    },
    {
      key: "model",
      header: "需求型号",
      render: (i) => <span className="font-mono font-medium">{i.model}</span>,
    },
    {
      key: "quantity",
      header: "数量",
      className: "text-right",
      cellClassName: "text-right tabular-nums",
      render: (i) => i.quantity,
    },
    {
      key: "matched",
      header: "匹配产品",
      render: (i) =>
        i.matched ? (
          <div>
            <div>{i.matched.name}</div>
            <div className="font-mono text-xs text-slate-500">
              {i.matched.model}
            </div>
          </div>
        ) : i.candidates.length ? (
          <span className="text-xs text-amber-800">
            请核对 {i.candidates.join(" / ")}
          </span>
        ) : (
          "—"
        ),
    },
    {
      key: "stock",
      header: "本行可用",
      className: "text-right",
      cellClassName: "text-right tabular-nums",
      render: (i) => (i.matched ? i.matched.stock : "—"),
    },
    {
      key: "status",
      header: "状态",
      render: (i) => (
        <StatusBadge
          status={i.ok ? "completed" : i.matched ? "processing" : "cancelled"}
          label={
            i.ok
              ? "库存充足"
              : i.matched
                ? `缺 ${i.shortage}`
                : i.candidates.length
                  ? "需核对"
                  : "未匹配"
          }
        />
      ),
    },
  ];

  return (
    <div>
      <AdminPageHeader
        title="BOM 配单"
        desc="每行填写型号和数量，用空格、逗号或 Tab 分隔。相同型号按行分配可用量，预览不改变实际库存。"
        actions={
          result && (
            <button type="button" className={btnGhost} onClick={exportResult}>
              导出配单 CSV
            </button>
          )
        }
      />

      {message && (
        <div className="mb-4 rounded-xl bg-red-50 px-4 py-2 text-sm text-red-700">
          {message}
        </div>
      )}

      <div className="grid min-w-0 gap-5">
        <AdminCard>
          <h2 className="mb-3 font-semibold">粘贴 BOM</h2>
          <textarea
            className={fieldClass + " min-h-[150px] font-mono text-sm"}
            placeholder={`示例：\nTNY286PG 5000\nLM2596SX-5.0/NOPB,2000\nFS8205A\t10000`}
            value={text}
            aria-label="物料清单"
            disabled={loading}
            onChange={(e) => {
              setText(e.target.value);
              setResult(null);
            }}
          />
          <button
            type="button"
            className={btnPrimary + " mt-3"}
            disabled={loading || !text.trim()}
            onClick={match}
          >
            {loading ? "匹配中..." : "批量查库存"}
          </button>
        </AdminCard>

        <div className="min-w-0">
          {result && (
            <div className="mb-3 flex flex-wrap items-center gap-3 text-sm text-slate-600">
              <span>共 {result.summary.total} 行</span>
              <span>已匹配 {result.summary.matched}</span>
              <span className="text-amber-700">
                缺货/未匹配 {result.summary.shortage}
              </span>
              <Link href="/admin/orders" className="text-brand hover:underline">
                去创建订单 →
              </Link>
            </div>
          )}
          <DataTable
            compact
            data={filteredItems}
            rowKey={(i) => String(i.lineNo)}
            columns={columns}
            pageSize={15}
            emptyTitle={result ? "未找到匹配行" : "尚未配单"}
            emptyDesc={
              result ? "调整搜索条件" : "左侧粘贴 BOM 后点击「批量查库存」"
            }
            toolbar={
              result ? (
                <AdminTableToolbar>
                  <input
                    className={fieldClass + " max-w-xs !py-2 text-sm"}
                    placeholder="搜索型号、匹配产品..."
                    value={keyword}
                    onChange={(e) => setKeyword(e.target.value)}
                  />
                  <span className="text-xs text-slate-500">
                    {filteredItems.length} 条
                  </span>
                </AdminTableToolbar>
              ) : undefined
            }
          />
        </div>
      </div>
    </div>
  );
}
