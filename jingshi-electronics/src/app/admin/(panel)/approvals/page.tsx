"use client";

import { useEffect, useMemo, useState } from "react";
import { adminFetch } from "@/lib/admin-client";
import { ACTION_LABELS, ENTITY_LABELS } from "@/lib/approval-labels";
import {
  AdminPageHeader,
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

type Approval = {
  id: string;
  entity: string;
  action: string;
  summary: string;
  status: string;
  reviewComment?: string | null;
  createdAt: string;
  reviewedAt?: string | null;
  submitter: { username: string; name: string };
  reviewer?: { username: string; name: string } | null;
};

export default function ApprovalsPage() {
  const [items, setItems] = useState<Approval[]>([]);
  const [role, setRole] = useState<"admin" | "staff">("admin");
  const [filter, setFilter] = useState("pending");
  const [selected, setSelected] = useState<Approval | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [comment, setComment] = useState("");
  const [message, setMessage] = useState("");
  const [keyword, setKeyword] = useState("");

  const filtered = useMemo(
    () =>
      filterByKeyword(items, keyword, (item) => [
        item.summary,
        item.submitter.name,
        item.submitter.username,
        ENTITY_LABELS[item.entity] || item.entity,
        ACTION_LABELS[item.action] || item.action,
        item.reviewComment,
      ]),
    [items, keyword],
  );

  async function reload() {
    const scope = role === "staff" ? "&scope=mine" : "";
    const res = await adminFetch(
      `/api/admin/approvals?status=${filter}${scope}`,
    );
    if (!res.ok) return;
    const data = await res.json();
    setItems(data.approvals || []);
    if (data.role) setRole(data.role);
  }

  useEffect(() => {
    const controller = new AbortController();
    void (async () => {
      const scope = role === "staff" ? "&scope=mine" : "";
      const res = await adminFetch(
        `/api/admin/approvals?status=${filter}${scope}`,
        { signal: controller.signal },
      );
      if (controller.signal.aborted || !res.ok) return;
      const data = await res.json();
      setItems(data.approvals || []);
      if (data.role) setRole(data.role);
    })();
    return () => controller.abort();
  }, [filter, role]);

  function openDetail(item: Approval) {
    setSelected(item);
    setComment("");
    setMessage("");
    setDrawerOpen(true);
  }

  function closeDrawer() {
    setDrawerOpen(false);
    setSelected(null);
    setComment("");
    setMessage("");
  }

  async function review(id: string, action: "approve" | "reject") {
    setMessage("");
    const res = await adminFetch(`/api/admin/approvals/${id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action, comment }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      setMessage(data.error || "审批失败");
      return;
    }
    setMessage(action === "approve" ? "已通过并执行" : "已驳回");
    closeDrawer();
    await reload();
  }

  const title = role === "admin" ? "审批中心" : "我的申请";
  const desc =
    role === "admin"
      ? "审核员工提交的增删改申请，可填写审批意见。通过后系统自动执行。"
      : "查看您提交的变更申请及管理员审批结果。";

  const columns: DataColumn<Approval>[] = [
    {
      key: "type",
      header: "类型",
      render: (item) => (
        <span className="text-xs font-medium text-brand">
          {ENTITY_LABELS[item.entity] || item.entity} ·{" "}
          {ACTION_LABELS[item.action] || item.action}
        </span>
      ),
    },
    {
      key: "summary",
      header: "摘要",
      render: (item) => <span className="font-medium">{item.summary}</span>,
    },
    {
      key: "submitter",
      header: "申请人",
      render: (item) => (
        <span className="text-sm">
          {item.submitter.name}
          <span className="text-xs text-slate-500">
            （{item.submitter.username}）
          </span>
        </span>
      ),
    },
    {
      key: "time",
      header: "提交时间",
      render: (item) => (
        <span className="text-xs text-slate-500">
          {new Date(item.createdAt).toLocaleString("zh-CN")}
        </span>
      ),
    },
    {
      key: "status",
      header: "状态",
      render: (item) => (
        <StatusBadge
          status={item.status}
          label={
            item.status === "pending"
              ? "待审批"
              : item.status === "approved"
                ? "已通过"
                : "已驳回"
          }
        />
      ),
    },
    {
      key: "actions",
      header: "操作",
      className: "text-right",
      cellClassName: "text-right",
      render: (item) => (
        <TableAction onClick={() => openDetail(item)}>
          {role === "admin" && item.status === "pending" ? "审批" : "查看"}
        </TableAction>
      ),
    },
  ];

  return (
    <div>
      <AdminPageHeader title={title} desc={desc} />

      {message && !drawerOpen && (
        <div className="mb-4 rounded-xl bg-brand/10 px-4 py-2 text-sm text-brand">
          {message}
        </div>
      )}

      <DataTable
        compact
        data={filtered}
        rowKey={(item) => item.id}
        columns={columns}
        onRowClick={openDetail}
        emptyTitle="暂无记录"
        emptyDesc={
          keyword
            ? "未找到匹配审批"
            : filter === "pending"
              ? "当前没有待处理的审批"
              : "切换筛选条件查看其他记录"
        }
        toolbar={
          <AdminTableToolbar>
            <div className="flex min-w-[200px] flex-1 flex-wrap items-center gap-2">
              <input
                className={fieldClass + " max-w-xs !py-2 text-sm"}
                placeholder="搜索摘要、申请人..."
                value={keyword}
                onChange={(e) => setKeyword(e.target.value)}
              />
              <FilterTabs
                compact
                value={filter}
                onChange={setFilter}
                options={[
                  { value: "pending", label: "待处理" },
                  { value: "approved", label: "已通过" },
                  { value: "rejected", label: "已驳回" },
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
        title="审批详情"
        footer={
          role === "admin" && selected?.status === "pending" ? (
            <div className="flex gap-2">
              <button
                type="button"
                className={btnPrimary}
                onClick={() => selected && review(selected.id, "approve")}
              >
                通过并执行
              </button>
              <button
                type="button"
                className={btnDanger}
                onClick={() => selected && review(selected.id, "reject")}
              >
                驳回
              </button>
            </div>
          ) : undefined
        }
      >
        {selected && (
          <div className="space-y-4 text-sm">
            <div>
              <div className="text-xs font-medium text-brand">
                {ENTITY_LABELS[selected.entity] || selected.entity} ·{" "}
                {ACTION_LABELS[selected.action] || selected.action}
              </div>
              <div className="mt-1 text-base font-semibold">
                {selected.summary}
              </div>
            </div>
            <div className="text-slate-600">
              <div>
                申请人：{selected.submitter.name}（{selected.submitter.username}
                ）
              </div>
              <div className="mt-1">
                提交时间：{new Date(selected.createdAt).toLocaleString("zh-CN")}
              </div>
              <div className="mt-2">
                <StatusBadge
                  status={selected.status}
                  label={
                    selected.status === "pending"
                      ? "待审批"
                      : selected.status === "approved"
                        ? "已通过"
                        : "已驳回"
                  }
                />
              </div>
            </div>
            {selected.reviewComment && (
              <div className="rounded-xl bg-slate-50 px-3 py-2">
                <div className="text-xs text-slate-500">审批意见</div>
                <div className="mt-1">{selected.reviewComment}</div>
                {selected.reviewer && (
                  <div className="mt-1 text-xs text-slate-500">
                    — {selected.reviewer.name}
                  </div>
                )}
              </div>
            )}
            {role === "admin" && selected.status === "pending" && (
              <textarea
                className={fieldClass}
                rows={3}
                placeholder="审批意见（驳回时必填）"
                value={comment}
                onChange={(e) => setComment(e.target.value)}
              />
            )}
            {message && <div className="text-brand">{message}</div>}
          </div>
        )}
      </AdminDrawer>
    </div>
  );
}
