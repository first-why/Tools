"use client";

import { useEffect, useMemo, useState } from "react";
import { adminFetch } from "@/lib/admin-client";
import {
  AdminCard,
  AdminPageHeader,
  btnGhost,
  fieldClass,
} from "@/components/admin/ui";
import {
  AdminTableToolbar,
  DataTable,
  filterByKeyword,
  type DataColumn,
} from "@/components/admin/data-table";
import { EXPORT_TYPES } from "@/lib/export-types";

type AuditLog = {
  id: string;
  username: string;
  displayName?: string | null;
  action: string;
  entity: string;
  summary: string;
  createdAt: string;
};

export default function AdminLogsPage() {
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [psiMonth, setPsiMonth] = useState(
    new Date().toISOString().slice(0, 7),
  );
  const [message, setMessage] = useState("");
  const [keyword, setKeyword] = useState("");

  const filtered = useMemo(
    () =>
      filterByKeyword(logs, keyword, (log) => [
        log.summary,
        log.username,
        log.displayName,
        log.entity,
        log.action,
      ]),
    [logs, keyword],
  );

  useEffect(() => {
    const controller = new AbortController();
    void (async () => {
      const res = await adminFetch("/api/admin/logs", {
        signal: controller.signal,
      });
      if (controller.signal.aborted) return;
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setMessage(data.error || "无法加载日志");
        return;
      }
      const data = await res.json();
      setLogs(data.logs || []);
    })();
    return () => controller.abort();
  }, []);

  function download(type: string) {
    const q =
      type === "psi"
        ? `?type=psi&month=${encodeURIComponent(psiMonth)}`
        : `?type=${encodeURIComponent(type)}`;
    return `/api/admin/export${q}`;
  }

  const columns: DataColumn<AuditLog>[] = [
    {
      key: "summary",
      header: "操作摘要",
      render: (log) => (
        <span className="font-medium text-slate-800">{log.summary}</span>
      ),
    },
    {
      key: "user",
      header: "操作人",
      render: (log) => log.displayName || log.username,
    },
    {
      key: "entity",
      header: "对象",
      render: (log) => (
        <span className="text-xs text-slate-500">
          {log.entity}/{log.action}
        </span>
      ),
    },
    {
      key: "time",
      header: "时间",
      render: (log) => (
        <span className="text-xs text-slate-500">
          {new Date(log.createdAt).toLocaleString("zh-CN")}
        </span>
      ),
    },
  ];

  return (
    <div>
      <AdminPageHeader
        title="操作日志与导出"
        desc="管理员可查看关键操作记录，并导出业务数据 CSV（Excel 可直接打开）。"
      />

      {message && (
        <div className="mb-4 rounded-xl bg-amber-50 px-4 py-2 text-sm text-amber-800">
          {message}
        </div>
      )}

      <AdminCard className="mb-6">
        <h2 className="mb-3 font-semibold">数据导出</h2>
        <div className="flex flex-wrap gap-2">
          {EXPORT_TYPES.map((t) => (
            <a key={t.id} download href={download(t.id)} className={btnGhost}>
              导出{t.label}
            </a>
          ))}
        </div>
        <div className="mt-4 flex flex-wrap items-center gap-2 text-sm text-slate-600">
          <span>进销存月份：</span>
          <input
            type="month"
            className={fieldClass + " max-w-[180px]"}
            value={psiMonth}
            onChange={(e) => setPsiMonth(e.target.value)}
          />
        </div>
      </AdminCard>

      <DataTable
        compact
        data={filtered}
        rowKey={(log) => log.id}
        columns={columns}
        pageSize={20}
        emptyTitle="暂无操作日志"
        emptyDesc={
          keyword ? "未找到匹配日志" : "管理员直接操作或审批通过后会记录在此"
        }
        toolbar={
          <AdminTableToolbar>
            <input
              className={fieldClass + " max-w-sm !py-2 text-sm"}
              placeholder="搜索摘要、操作人、模块..."
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
            />
            <span className="text-xs text-slate-500">{filtered.length} 条</span>
          </AdminTableToolbar>
        }
      />
    </div>
  );
}
