"use client";
import { useInteractive } from "@/lib/use-interactive";

import { FormEvent, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { PasswordField } from "@/components/PasswordField";
import { returnPath } from "@/lib/return-path";

export default function SiteLoginForm() {
  const search = useSearchParams();
  const from = search.get("from") || "";
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const interactive = useInteractive();
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError("");
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json; charset=utf-8" },
        body: JSON.stringify({ username: username.trim(), password }),
      });
      const data = await res.json().catch(() => ({}));
      setLoading(false);
      if (!res.ok) {
        setError(
          typeof data.error === "string"
            ? data.error
            : `登录失败（${res.status}）`,
        );
        return;
      }

      window.location.replace(returnPath(from, data.user?.role || ""));
    } catch {
      setError("连接中断，请检查网络后重试");
    } finally {
      setLoading(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="card mx-auto max-w-md p-8">
      <h1 className="text-2xl font-bold">登录</h1>
      <label className="mt-6 block text-sm">
        <span className="mb-1.5 block font-medium">账号</span>
        <input
          className="w-full rounded-xl border border-line bg-slate-50 px-3 py-2.5 text-sm outline-none focus:border-brand focus:bg-white"
          disabled={!interactive}
          value={username}
          onChange={(e) => setUsername(e.target.value)}
          autoComplete="username"
          placeholder="账号或已注册的手机号"
          required
          maxLength={64}
        />
      </label>
      <PasswordField
        label="密码"
        value={password}
        onChange={setPassword}
        autoComplete="current-password"
      />
      {error && (
        <div
          role="alert"
          className="mt-4 rounded-xl bg-red-50 px-3 py-2 text-sm text-red-600"
        >
          {error}
        </div>
      )}
      <button
        type="submit"
        disabled={!interactive || loading}
        className="btn-primary mt-6 w-full disabled:opacity-60"
      >
        {loading ? "登录中..." : "登录"}
      </button>
      <p className="mt-4 text-center text-sm text-muted">
        还没有账号？
        <Link
          href={
            from ? "/register?from=" + encodeURIComponent(from) : "/register"
          }
          className="ml-1 font-semibold text-brand"
        >
          去注册
        </Link>
      </p>
    </form>
  );
}
