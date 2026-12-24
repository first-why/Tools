"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";
import { adminFetch } from "@/lib/admin-client";
import { PasswordField } from "@/components/PasswordField";
import {
  AdminPageHeader,
  btnGhost,
  btnPrimary,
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

type User = {
  id: string;
  username: string;
  name: string;
  role: string;
  active: boolean;
};

const emptyForm = {
  username: "",
  password: "",
  name: "",
  role: "staff",
};

export default function UsersClient() {
  const [resetId, setResetId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [users, setUsers] = useState<User[]>([]);
  const [form, setForm] = useState(emptyForm);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [message, setMessage] = useState("");
  const [keyword, setKeyword] = useState("");

  const filtered = useMemo(
    () => filterByKeyword(users, keyword, (u) => [u.username, u.name, u.role]),
    [users, keyword],
  );

  async function reload() {
    const res = await adminFetch("/api/admin/users");
    if (!res.ok) return;
    const data = await res.json();
    setUsers(data.users || []);
  }

  useEffect(() => {
    const controller = new AbortController();
    void (async () => {
      const res = await adminFetch("/api/admin/users", {
        signal: controller.signal,
      });
      if (controller.signal.aborted || !res.ok) return;
      const data = await res.json();
      setUsers(data.users || []);
    })();
    return () => controller.abort();
  }, []);

  function openCreate() {
    setResetId(null);
    setForm(emptyForm);
    setMessage("");
    setDrawerOpen(true);
  }

  function closeDrawer() {
    setResetId(null);
    setDrawerOpen(false);
    setForm(emptyForm);
    setMessage("");
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setMessage("");
    if (saving) return;
    setSaving(true);
    try {
      const res = await adminFetch(
        "/api/admin/users" + (resetId ? "/" + resetId : ""),
        {
          method: resetId ? "PUT" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(resetId ? { password: form.password } : form),
        },
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setMessage(data.error || "保存失败");
        return;
      }
      if (data.relogin) {
        window.location.replace("/login?from=/admin/users");
        return;
      }
      closeDrawer();
      setMessage(resetId ? "密码已修改，该账号需重新登录" : "员工账号已创建");
      await reload();
    } catch {
      setMessage("连接失败，请刷新后检查保存结果");
    } finally {
      setSaving(false);
    }
  }

  async function toggleActive(user: User) {
    const res = await adminFetch(`/api/admin/users/${user.id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ active: !user.active }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      setMessage(data.error || "操作失败");
      return;
    }
    await reload();
  }

  const columns: DataColumn<User>[] = [
    {
      key: "name",
      header: "姓名",
      render: (u) => (
        <div>
          <div className="font-medium">{u.name}</div>
          <div className="text-xs text-slate-500">{u.username}</div>
        </div>
      ),
    },
    {
      key: "role",
      header: "角色",
      render: (u) => (
        <StatusBadge
          status={u.role === "admin" ? "confirmed" : "planned"}
          label={u.role === "admin" ? "管理员" : "普通员工"}
        />
      ),
    },
    {
      key: "active",
      header: "状态",
      render: (u) => (
        <StatusBadge
          status={u.active ? "completed" : "cancelled"}
          label={u.active ? "启用" : "已停用"}
        />
      ),
    },
    {
      key: "actions",
      header: "操作",
      className: "text-right",
      cellClassName: "text-right",
      render: (u) => (
        <div className="flex items-center justify-end gap-2">
          <TableAction
            onClick={() => {
              setResetId(u.id);
              setForm({ ...emptyForm, username: u.username });
              setMessage("");
              setDrawerOpen(true);
            }}
          >
            重设密码
          </TableAction>
          <TableAction danger={u.active} onClick={() => toggleActive(u)}>
            {u.active ? "停用" : "启用"}
          </TableAction>
        </div>
      ),
    },
  ];

  return (
    <div>
      <AdminPageHeader
        title="员工账号管理"
        desc="仅管理员可添加员工或管理员账号。员工的所有增删改需经审批后生效。"
        actions={
          <button type="button" className={btnPrimary} onClick={openCreate}>
            + 新增账号
          </button>
        }
      />

      {message && !drawerOpen && (
        <div className="mb-4 rounded-xl bg-brand/10 px-4 py-2 text-sm text-brand">
          {message}
        </div>
      )}

      <DataTable
        compact
        data={filtered}
        rowKey={(u) => u.id}
        columns={columns}
        emptyTitle="暂无员工账号"
        emptyDesc={keyword ? "未找到匹配账号" : "点击右上角创建新账号"}
        toolbar={
          <AdminTableToolbar>
            <input
              className={fieldClass + " max-w-xs !py-2 text-sm"}
              placeholder="搜索账号、姓名..."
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
        title={resetId ? "重设密码 · " + form.username : "新增账号"}
        footer={
          <div className="flex gap-2">
            <button
              type="submit"
              form="user-form"
              disabled={saving}
              className={btnPrimary}
            >
              {saving ? "保存中…" : resetId ? "确认修改" : "创建账号"}
            </button>
            <button type="button" className={btnGhost} onClick={closeDrawer}>
              取消
            </button>
          </div>
        }
      >
        <form id="user-form" onSubmit={onSubmit} className="space-y-3">
          {resetId ? (
            <p className="text-sm text-slate-600">
              保存后，此账号的所有设备都需要重新登录。
            </p>
          ) : (
            <input
              className={fieldClass}
              required
              placeholder="登录账号 *"
              value={form.username}
              onChange={(e) => setForm({ ...form, username: e.target.value })}
            />
          )}
          <PasswordField
            required
            placeholder={
              resetId ? "新密码（至少 12 位）" : "初始密码（至少 12 位）"
            }
            value={form.password}
            onChange={(v) => setForm({ ...form, password: v })}
            autoComplete="new-password"
            inputClassName={fieldClass + " pr-16"}
          />
          {!resetId && (
            <>
              <input
                className={fieldClass}
                placeholder="姓名"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
              />
              <select
                className={fieldClass}
                value={form.role}
                onChange={(e) => setForm({ ...form, role: e.target.value })}
              >
                <option value="staff">普通员工</option>
                <option value="admin">管理员</option>
              </select>
            </>
          )}
          {message && <div className="text-sm text-brand">{message}</div>}
        </form>
      </AdminDrawer>
    </div>
  );
}
