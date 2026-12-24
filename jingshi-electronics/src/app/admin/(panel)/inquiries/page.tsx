"use client";

import { useEffect, useMemo, useState } from "react";
import { adminFetch } from "@/lib/admin-client";
import {
  AdminPageHeader,
  btnPrimary,
  btnDanger,
  btnGhost,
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
import { INQUIRY_STATUS, statusLabel } from "@/lib/utils";
import { getMutationFeedback } from "@/lib/admin-form";

type Inquiry = {
  convertedOrderNo?: string | null;
  id: string;
  name: string;
  companyName?: string | null;
  phone: string;
  email?: string | null;
  product?: string | null;
  message: string;
  status: string;
  remark?: string | null;
  createdAt: string;
};

export default function AdminInquiriesPage() {
  const [items, setItems] = useState<Inquiry[]>([]);
  const [filter, setFilter] = useState("all");
  const [keyword, setKeyword] = useState("");
  const [message, setMessage] = useState("");
  const [active, setActive] = useState<Inquiry | null>(null);
  const [draftStatus, setDraftStatus] = useState("");
  const [draftRemark, setDraftRemark] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    void (async () => {
      const q = filter === "all" ? "" : `?status=${filter}`;
      const res = await adminFetch(`/api/admin/inquiries${q}`, {
        signal: controller.signal,
      });
      if (controller.signal.aborted || !res.ok) return;
      const data = await res.json();
      setItems(data.inquiries || []);
    })();
    return () => controller.abort();
  }, [filter]);

  async function reload() {
    const q = filter === "all" ? "" : `?status=${filter}`;
    const res = await adminFetch(`/api/admin/inquiries${q}`);
    if (!res.ok) return;
    const data = await res.json();
    setItems(data.inquiries || []);
  }

  const filtered = useMemo(() => {
    const q = keyword.trim().toLowerCase();
    if (!q) return items;
    return items.filter(
      (item) =>
        item.name.toLowerCase().includes(q) ||
        item.phone.includes(q) ||
        (item.companyName || "").toLowerCase().includes(q) ||
        (item.product || "").toLowerCase().includes(q),
    );
  }, [items, keyword]);

  function openDetail(item: Inquiry) {
    setActive(item);
    setDraftStatus(item.status);
    setDraftRemark(item.remark || "");
    setMessage("");
  }

  function closeDetail() {
    setActive(null);
    setMessage("");
  }

  async function saveDetail() {
    if (!active) return;
    const res = await adminFetch(`/api/admin/inquiries/${active.id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: draftStatus, remark: draftRemark }),
    });
    const data = await res.json().catch(() => ({}));
    const feedback = getMutationFeedback(res, data);
    if (!feedback.ok) {
      setMessage(feedback.message);
      return;
    }
    setMessage(feedback.pending ? feedback.message : "已保存");
    await reload();
    if (!feedback.pending) closeDetail();
  }

  async function convertToOrder(id: string) {
    if (
      !confirm(
        "将生成一张待确认订单，默认数量为 1。请按询价内容核对数量、单价和产品后再发货。继续吗？",
      )
    )
      return;
    const res = await adminFetch(`/api/admin/inquiries/${id}/convert`, {
      method: "POST",
    });
    const data = await res.json().catch(() => ({}));
    const feedback = getMutationFeedback(res, data);
    if (!feedback.ok) {
      setMessage(feedback.message);
      return;
    }
    const orderNo = data.result?.order?.orderNo;
    setMessage(
      feedback.pending
        ? feedback.message
        : orderNo
          ? `已转订单 ${orderNo}`
          : "已转订单",
    );
    await reload();
    closeDetail();
  }

  async function remove(id: string) {
    if (!confirm("确定删除该询价？")) return;
    const res = await adminFetch(`/api/admin/inquiries/${id}`, {
      method: "DELETE",
    });
    const data = await res.json().catch(() => ({}));
    const feedback = getMutationFeedback(res, data);
    if (!feedback.ok) {
      setMessage(feedback.message);
      return;
    }
    await reload();
    closeDetail();
  }

  const columns: DataColumn<Inquiry>[] = [
    {
      key: "time",
      header: "提交时间",
      render: (i) => (
        <span className="whitespace-nowrap text-xs text-slate-600">
          {new Date(i.createdAt).toLocaleString("zh-CN")}
        </span>
      ),
    },
    {
      key: "name",
      header: "联系人",
      render: (i) => (
        <div>
          <div className="font-medium">{i.name}</div>
          <div className="text-xs text-slate-500">{i.phone}</div>
        </div>
      ),
    },
    {
      key: "company",
      header: "公司",
      render: (i) => i.companyName || "—",
    },
    {
      key: "product",
      header: "意向产品",
      render: (i) =>
        i.product ? (
          <span className="font-mono text-xs">{i.product}</span>
        ) : (
          "—"
        ),
    },
    {
      key: "status",
      header: "状态",
      render: (i) => (
        <StatusBadge
          status={i.status}
          label={statusLabel(INQUIRY_STATUS, i.status)}
        />
      ),
    },
    {
      key: "message",
      header: "留言摘要",
      render: (i) => (
        <span className="line-clamp-1 max-w-[200px] text-slate-600">
          {i.message}
        </span>
      ),
    },
    {
      key: "actions",
      header: "操作",
      className: "text-right",
      cellClassName: "text-right whitespace-nowrap",
      render: (i) => (
        <>
          {i.convertedOrderNo && (
            <span className="text-xs text-emerald-700">
              {i.convertedOrderNo}
            </span>
          )}
          <TableAction onClick={() => openDetail(i)}>详情</TableAction>
          {!i.convertedOrderNo && !["done", "closed"].includes(i.status) && (
            <TableAction onClick={() => convertToOrder(i.id)}>
              转订单
            </TableAction>
          )}
        </>
      ),
    },
  ];

  return (
    <div>
      <AdminPageHeader
        title="询价留言"
        desc="表格浏览全部询价，点击行查看详情、改状态或转订单。"
      />

      <DataTable
        compact
        data={filtered}
        rowKey={(i) => i.id}
        columns={columns}
        onRowClick={openDetail}
        emptyTitle="暂无询价留言"
        emptyDesc="官网提交后会显示在这里"
        toolbar={
          <AdminTableToolbar>
            <input
              className={fieldClass + " max-w-xs !py-2 text-sm"}
              placeholder="搜索姓名、电话、公司、型号..."
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
            />
            <FilterTabs
              compact
              value={filter}
              onChange={setFilter}
              options={[
                { value: "all", label: "全部" },
                ...INQUIRY_STATUS.map((s) => ({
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
        open={Boolean(active)}
        onClose={closeDetail}
        wide
        title={active ? `${active.name} 的询价` : "询价详情"}
        subtitle={active?.phone}
        footer={
          active && (
            <div className="flex flex-wrap gap-2">
              <button type="button" className={btnPrimary} onClick={saveDetail}>
                保存
              </button>
              {!active.convertedOrderNo &&
                !["done", "closed"].includes(active.status) && (
                  <button
                    type="button"
                    className={btnGhost}
                    onClick={() => convertToOrder(active.id)}
                  >
                    转订单
                  </button>
                )}
              <button
                type="button"
                className={btnDanger}
                onClick={() => remove(active.id)}
              >
                删除
              </button>
            </div>
          )
        }
      >
        {active && (
          <div className="space-y-4">
            <dl className="grid grid-cols-2 gap-3 text-sm">
              <div>
                <dt className="text-xs text-slate-500">公司</dt>
                <dd>{active.companyName || "—"}</dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">邮箱</dt>
                <dd>{active.email || "—"}</dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">意向产品</dt>
                <dd className="font-mono">{active.product || "—"}</dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">提交时间</dt>
                <dd>{new Date(active.createdAt).toLocaleString("zh-CN")}</dd>
              </div>
            </dl>
            <div>
              <div className="mb-1 text-xs font-medium text-slate-500">
                客户留言
              </div>
              <p className="rounded-lg bg-slate-50 p-3 text-sm leading-7 whitespace-pre-wrap">
                {active.message}
              </p>
            </div>
            <select
              className={fieldClass}
              value={draftStatus}
              onChange={(e) => setDraftStatus(e.target.value)}
            >
              {INQUIRY_STATUS.map((s) => (
                <option key={s.value} value={s.value}>
                  {s.label}
                </option>
              ))}
            </select>
            <textarea
              className={fieldClass}
              rows={3}
              placeholder="内部备注"
              value={draftRemark}
              onChange={(e) => setDraftRemark(e.target.value)}
            />
            {message && <div className="text-sm text-brand">{message}</div>}
          </div>
        )}
      </AdminDrawer>
    </div>
  );
}
