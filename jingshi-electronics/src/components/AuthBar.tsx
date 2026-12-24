"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { isAbortError } from "@/lib/abort";
import { isInternalRole, roleLabel } from "@/lib/roles";

type Me = {
  username: string;
  name: string;
  role: string;
};

export function AuthBar() {
  const router = useRouter();
  const [user, setUser] = useState<Me | null>(null);
  const [ready, setReady] = useState(false);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const res = await fetch("/api/auth/me", { credentials: "same-origin" });
        if (cancelled) return;
        const data = await res.json().catch(() => ({ user: null }));
        if (!cancelled) setUser(data.user || null);
      } catch (err) {
        if (cancelled || isAbortError(err)) return;
        if (!cancelled) setUser(null);
      } finally {
        if (!cancelled) setReady(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  async function logout() {
    await fetch("/api/auth/logout", {
      method: "POST",
      credentials: "same-origin",
    });
    setOpen(false);
    setUser(null);
    router.replace("/");
    router.refresh();
  }

  if (!ready || !user) {
    return (
      <div className="flex items-center gap-2">
        <Link
          href="/login"
          className="rounded-full px-3 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100"
        >
          登录
        </Link>
        <Link
          href="/register"
          className="rounded-full border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-800 hover:bg-slate-50"
        >
          注册
        </Link>
      </div>
    );
  }

  return (
    <div className="relative">
      <button
        type="button"
        aria-expanded={open}
        className="max-w-28 truncate rounded-full bg-slate-100 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-200"
        onClick={() => setOpen((v) => !v)}
      >
        {user.name || user.username} ▾
      </button>
      {open && (
        <div className="absolute right-0 z-50 mt-2 w-48 rounded-2xl border border-line bg-white p-2 shadow-lg">
          <div className="px-3 py-2 text-xs text-muted">
            {roleLabel(user.role)}
          </div>
          {isInternalRole(user.role) && (
            <Link
              href="/admin"
              className="block rounded-xl px-3 py-2 text-sm font-semibold text-brand hover:bg-brand/10"
            >
              进入后台
            </Link>
          )}
          <button
            type="button"
            className="block w-full rounded-xl px-3 py-2 text-left text-sm hover:bg-slate-50"
            onClick={logout}
          >
            退出登录
          </button>
        </div>
      )}
    </div>
  );
}
