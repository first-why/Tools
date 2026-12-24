"use client";
import { useInteractive } from "@/lib/use-interactive";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { company, navItems } from "@/data/company";
import { AuthBar } from "@/components/AuthBar";

export function Header() {
  const interactive = useInteractive();
  const pathname = usePathname();
  const [open, setOpen] = useState(false);

  const isActive = (href: string) => {
    if (href === "/") return pathname === "/";
    return pathname === href || pathname.startsWith(`${href}/`);
  };

  return (
    <header className="sticky top-0 z-50 border-b border-line/80 bg-white/90 backdrop-blur-md">
      <div className="container-page flex h-16 items-center justify-between gap-1 sm:gap-4">
        <Link href="/" className="flex shrink-0 items-center gap-1.5 sm:gap-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-brand to-accent text-sm font-bold text-white shadow-lg shadow-brand/25">
            晶世
          </span>
          <span className="leading-tight">
            <span className="block text-sm font-bold text-foreground sm:text-base">
              {company.shortName}
            </span>
            <span className="hidden text-xs text-muted sm:block">
              JingShi Electronics
            </span>
          </span>
        </Link>

        <nav className="hidden items-center gap-1 lg:flex">
          {navItems.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className={`rounded-full px-2.5 py-2 text-sm font-medium transition ${
                isActive(item.href)
                  ? "bg-brand/10 text-brand"
                  : "text-slate-600 hover:bg-slate-100 hover:text-foreground"
              }`}
            >
              {item.label}
            </Link>
          ))}
        </nav>

        <div className="flex items-center gap-2">
          <AuthBar />
          <Link
            href="/contact"
            className="hidden rounded-full bg-brand px-4 py-2 text-sm font-semibold text-white shadow-md shadow-brand/20 transition hover:bg-brand-dark sm:inline-flex"
          >
            立即询价
          </Link>
          <button
            type="button"
            disabled={!interactive}
            aria-expanded={open}
            aria-label={open ? "关闭菜单" : "打开菜单"}
            className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-line lg:hidden"
            onClick={() => setOpen((v) => !v)}
          >
            <span className="text-xl">{open ? "×" : "☰"}</span>
          </button>
        </div>
      </div>

      {open && (
        <div className="border-t border-line bg-white lg:hidden">
          <nav className="container-page flex flex-col gap-1 py-3">
            {navItems.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setOpen(false)}
                className={`rounded-xl px-3 py-2.5 text-sm font-medium ${
                  isActive(item.href)
                    ? "bg-brand/10 text-brand"
                    : "text-slate-700"
                }`}
              >
                {item.label}
              </Link>
            ))}
            <Link
              href="/contact"
              onClick={() => setOpen(false)}
              className="mt-1 rounded-xl bg-brand px-3 py-2.5 text-center text-sm font-semibold text-white"
            >
              立即询价
            </Link>
          </nav>
        </div>
      )}
    </header>
  );
}
