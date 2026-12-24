"use client";

import Link from "next/link";
import { useState } from "react";
import {
  LayoutGrid,
  ClipboardCheck,
  Cpu,
  Warehouse,
  ShoppingCart,
  Factory,
  PackageCheck,
  ChartNoAxesCombined,
  Landmark,
  ContactRound,
  MessagesSquare,
  ListChecks,
  UserRoundCheck,
  Handshake,
  Users,
  ScrollText,
  Menu,
  X,
  type LucideIcon,
} from "lucide-react";
import { usePathname, useRouter } from "next/navigation";
import { adminFetch } from "@/lib/admin-client";
import {
  flattenNav,
  navGroupsAdmin,
  navGroupsStaff,
  type NavItem,
} from "@/components/admin/nav";

const icons: Record<string, LucideIcon> = {
  "/admin": LayoutGrid,
  "/admin/approvals": ClipboardCheck,
  "/admin/products": Cpu,
  "/admin/inventory": Warehouse,
  "/admin/purchases": ShoppingCart,
  "/admin/production": Factory,
  "/admin/orders": PackageCheck,
  "/admin/psi": ChartNoAxesCombined,
  "/admin/reconciliation": Landmark,
  "/admin/customers": ContactRound,
  "/admin/inquiries": MessagesSquare,
  "/admin/bom": ListChecks,
  "/admin/visitors": UserRoundCheck,
  "/admin/partners": Handshake,
  "/admin/users": Users,
  "/admin/logs": ScrollText,
};
function isActive(pathname: string, item: NavItem) {
  if (item.exact) return pathname === item.href;
  return pathname === item.href || pathname.startsWith(`${item.href}/`);
}

export function AdminShell({
  children,
  username,
  name,
  role,
}: {
  children: React.ReactNode;
  username: string;
  name: string;
  role: "admin" | "staff";
}) {
  const [expanded, setExpanded] = useState(false);
  const pathname = usePathname();
  const router = useRouter();
  const groups = role === "admin" ? navGroupsAdmin : navGroupsStaff;
  const flatNav = flattenNav(groups);
  const roleLabel = role === "admin" ? "管理员" : "普通员工";

  async function logout() {
    await adminFetch("/api/auth/logout", { method: "POST" });
    router.replace("/");
    router.refresh();
  }

  return (
    <div className="min-h-screen bg-[#f4f7fb] text-slate-900">
      <div className="mx-auto flex min-h-screen max-w-[1660px]">
        <aside className="sticky top-0 hidden h-screen w-56 xl:w-60 shrink-0 flex-col bg-slate-950 text-white md:flex">
          <div className="border-b border-white/10 px-5 py-5">
            <div className="flex items-center gap-3">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-brand to-accent text-xs font-bold">
                晶世
              </span>
              <div>
                <div className="text-sm font-bold">晶世电子后台</div>
                <div className="text-xs text-slate-400">内部管理系统</div>
              </div>
            </div>
          </div>
          <nav className="flex-1 space-y-4 overflow-y-auto p-3">
            {groups.map((group) => (
              <div key={group.title}>
                <div className="mb-2 px-3 text-[11px] font-semibold tracking-wider text-slate-400 uppercase">
                  {group.title}
                </div>
                <div className="space-y-0.5">
                  {group.items.map((item) => {
                    const active = isActive(pathname, item);
                    const Icon = icons[item.href] || LayoutGrid;
                    return (
                      <Link
                        key={item.href}
                        href={item.href}
                        aria-current={active ? "page" : undefined}
                        className={`flex items-center gap-3 rounded-lg px-3 py-2 text-sm transition ${
                          active
                            ? "bg-brand font-medium text-white shadow-md shadow-brand/25"
                            : "text-slate-300 hover:bg-white/10 hover:text-white"
                        }`}
                      >
                        <Icon size={17} strokeWidth={1.8} aria-hidden />
                        {item.label}
                      </Link>
                    );
                  })}
                </div>
              </div>
            ))}
          </nav>
          <div className="border-t border-white/10 p-4">
            <Link
              href="/"
              className="block rounded-lg px-3 py-2 text-xs text-slate-400 transition hover:bg-white/10 hover:text-white"
            >
              ← 返回官网
            </Link>
          </div>
        </aside>

        <div className="flex min-w-0 flex-1 flex-col">
          <header className="sticky top-0 z-40 flex items-center justify-between border-b border-slate-200/80 bg-white/90 px-4 py-3 backdrop-blur-md sm:px-6">
            <button
              type="button"
              className="mr-3 rounded-lg border border-slate-200 p-2 md:hidden"
              aria-label="后台导航"
              aria-expanded={expanded}
              onClick={() => setExpanded(!expanded)}
            >
              {expanded ? <X size={19} /> : <Menu size={19} />}
            </button>
            <div className="min-w-0 flex-1">
              <div className="truncate text-sm font-semibold text-slate-900">
                东莞市晶世电子有限公司
              </div>
              <div className="truncate text-xs text-slate-500" title={username}>
                {name} · {roleLabel}
              </div>
            </div>
            <div className="flex items-center gap-2">
              {role === "staff" && (
                <span className="hidden rounded-full bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-700 ring-1 ring-amber-100 sm:inline">
                  变更需审批
                </span>
              )}
              <Link
                href="/"
                className="rounded-lg px-3 py-1.5 text-sm text-slate-600 transition hover:bg-slate-100 md:hidden"
              >
                官网
              </Link>
              <button
                type="button"
                onClick={logout}
                className="rounded-lg bg-slate-900 px-3 py-1.5 text-sm text-white transition hover:bg-slate-800"
              >
                退出
              </button>
            </div>
          </header>

          {expanded && (
            <nav
              aria-label="后台模块"
              className="sticky top-[60px] z-30 grid max-h-[72dvh] grid-cols-2 gap-1.5 overflow-auto border-b border-slate-200 bg-white p-3 shadow-lg md:hidden"
            >
              {flatNav.map((item) => {
                const Icon = icons[item.href] || LayoutGrid;
                const active = isActive(pathname, item);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    aria-current={active ? "page" : undefined}
                    onClick={() => setExpanded(false)}
                    className={
                      "flex items-center gap-2 rounded-lg p-3 text-sm font-medium " +
                      (active
                        ? "bg-brand text-white"
                        : "bg-slate-50 text-slate-700")
                    }
                  >
                    <Icon aria-hidden size={16} />
                    {item.label}
                  </Link>
                );
              })}
            </nav>
          )}

          <main className="min-w-0 flex-1 p-4 sm:p-6">{children}</main>
        </div>
      </div>
    </div>
  );
}
