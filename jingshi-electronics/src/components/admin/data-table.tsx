"use client";

import { useMemo, useState } from "react";
import { AdminCard, EmptyState, btnGhost } from "@/components/admin/ui";

export type DataColumn<T> = {
  key: string;
  header: string;
  className?: string;
  cellClassName?: string;
  render: (row: T) => React.ReactNode;
};

export function AdminTableToolbar({ children }: { children: React.ReactNode }) {
  return (
    <div className="mb-3 flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
      {children}
    </div>
  );
}

export function DataTable<T>({
  columns,
  data,
  rowKey,
  emptyTitle = "暂无数据",
  emptyDesc,
  pageSize = 15,
  onRowClick,
  toolbar,
  compact,
}: {
  columns: DataColumn<T>[];
  data: T[];
  rowKey: (row: T) => string;
  emptyTitle?: string;
  emptyDesc?: string;
  pageSize?: number;
  onRowClick?: (row: T) => void;
  toolbar?: React.ReactNode;
  compact?: boolean;
}) {
  const [page, setPage] = useState(1);

  const totalPages = Math.max(1, Math.ceil(data.length / pageSize));
  const safePage = Math.min(page, totalPages);

  const pageData = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return data.slice(start, start + pageSize);
  }, [data, safePage, pageSize]);

  const cellPad = compact ? "px-3 py-2" : "px-3 py-2.5";

  return (
    <AdminCard className="!p-0 overflow-hidden">
      {toolbar && <div className="px-4 pt-4">{toolbar}</div>}
      <div className="overflow-x-auto">
        <table className="admin-data-table w-full min-w-[720px] text-left text-sm">
          <thead className="border-y border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500">
            <tr>
              {columns.map((col) => (
                <th
                  key={col.key}
                  className={`${cellPad} ${col.className || ""}`}
                >
                  {col.header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {pageData.length === 0 && (
              <tr>
                <td colSpan={columns.length} className="p-0">
                  <EmptyState title={emptyTitle} desc={emptyDesc} />
                </td>
              </tr>
            )}
            {pageData.map((row, i) => (
              <tr
                key={rowKey(row)}
                className={`border-b border-slate-100 transition ${
                  onRowClick
                    ? "cursor-pointer hover:bg-brand/5"
                    : "hover:bg-slate-50/80"
                } ${i % 2 === 1 ? "bg-slate-50/40" : "bg-white"}`}
                onClick={onRowClick ? () => onRowClick(row) : undefined}
              >
                {columns.map((col) => (
                  <td
                    key={col.key}
                    data-label={col.header}
                    className={`${cellPad} align-middle ${col.cellClassName || ""}`}
                    onClick={
                      col.key === "actions"
                        ? (e) => e.stopPropagation()
                        : undefined
                    }
                  >
                    <div className="admin-cell">{col.render(row)}</div>
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {data.length > pageSize && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-slate-50 px-4 py-2.5 text-xs text-slate-600">
          <span>
            共 {data.length} 条 · 第 {safePage}/{totalPages} 页
          </span>
          <div className="flex gap-1">
            <button
              type="button"
              className={btnGhost + " !px-2.5 !py-1.5 text-xs"}
              disabled={safePage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              上一页
            </button>
            <button
              type="button"
              className={btnGhost + " !px-2.5 !py-1.5 text-xs"}
              disabled={safePage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            >
              下一页
            </button>
          </div>
        </div>
      )}
    </AdminCard>
  );
}

export function filterByKeyword<T>(
  rows: T[],
  keyword: string,
  pick: (row: T) => Array<string | null | undefined | number>,
): T[] {
  const q = keyword.trim().toLowerCase();
  if (!q) return rows;
  return rows.filter((row) =>
    pick(row).some((value) =>
      String(value ?? "")
        .toLowerCase()
        .includes(q),
    ),
  );
}

export function TableAction({
  children,
  onClick,
  danger,
}: {
  children: React.ReactNode;
  onClick: () => void;
  danger?: boolean;
}) {
  return (
    <button
      type="button"
      className={`mr-2 py-1 text-xs font-medium ${
        danger
          ? "text-red-600 hover:text-red-700"
          : "text-brand hover:text-brand-dark"
      }`}
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
    >
      {children}
    </button>
  );
}
