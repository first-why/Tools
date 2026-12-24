"use client";

import { useEffect, useMemo, useState } from "react";
import { adminFetch } from "@/lib/admin-client";
import { AdminPageHeader, fieldClass } from "@/components/admin/ui";
import {
  AdminTableToolbar,
  DataTable,
  type DataColumn,
} from "@/components/admin/data-table";

type Visitor = {
  id: string;
  name: string;
  phone: string | null;
  username: string;
  createdAt: string;
};

export default function VisitorsPage() {
  const [items, setItems] = useState<Visitor[]>([]);
  const [keyword, setKeyword] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    void (async () => {
      const res = await adminFetch("/api/admin/visitors", {
        signal: controller.signal,
      });
      if (controller.signal.aborted || !res.ok) return;
      const data = await res.json();
      setItems(data.visitors || []);
    })();
    return () => controller.abort();
  }, []);

  const filtered = useMemo(() => {
    const q = keyword.trim().toLowerCase();
    if (!q) return items;
    return items.filter(
      (item) =>
        item.name.toLowerCase().includes(q) ||
        (item.phone || item.username).includes(q),
    );
  }, [items, keyword]);

  const columns: DataColumn<Visitor>[] = [
    {
      key: "name",
      header: "姓名",
      render: (v) => <span className="font-medium">{v.name}</span>,
    },
    {
      key: "phone",
      header: "手机号",
      render: (v) => <span className="font-mono">{v.phone || v.username}</span>,
    },
    {
      key: "createdAt",
      header: "注册时间",
      render: (v) => (
        <span className="text-slate-500">
          {new Date(v.createdAt).toLocaleString("zh-CN")}
        </span>
      ),
    },
  ];

  return (
    <div>
      <AdminPageHeader
        title="官网注册访客"
        desc="访客在官网自行注册的手机号会显示在这里。"
      />

      <DataTable
        compact
        data={filtered}
        rowKey={(v) => v.id}
        columns={columns}
        emptyTitle="暂无访客注册"
        toolbar={
          <AdminTableToolbar>
            <input
              className={fieldClass + " max-w-sm"}
              placeholder="搜索姓名或手机号..."
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
            />
            <span className="text-sm text-slate-500">
              共 {filtered.length} 位访客
            </span>
          </AdminTableToolbar>
        }
      />
    </div>
  );
}
