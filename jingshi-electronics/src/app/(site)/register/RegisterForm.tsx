"use client";
import { useInteractive } from "@/lib/use-interactive";

import { FormEvent, useState } from "react";
import Link from "next/link";
import { PasswordField } from "@/components/PasswordField";

export default function RegisterForm({ from }: { from: string }) {
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const interactive = useInteractive();
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError("");
    try {
      const res = await fetch("/api/auth/register", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json; charset=utf-8" },
        body: JSON.stringify({
          name: name.trim(),
          phone: phone.trim(),
          password,
        }),
      });
      const data = await res.json().catch(() => ({}));
      setLoading(false);
      if (!res.ok) {
        setError(
          typeof data.error === "string"
            ? data.error
            : `注册失败（${res.status}）`,
        );
        return;
      }
      window.location.replace(from);
    } catch {
      setError("连接中断，请检查网络后重试");
    } finally {
      setLoading(false);
    }
  }

  return (
    <section className="container-page py-16">
      <form onSubmit={onSubmit} className="card mx-auto max-w-md p-8">
        <h1 className="text-2xl font-bold">注册访客账户</h1>
        <p className="mt-2 text-sm text-muted">
          注册后可下载产品资料。此版本不验证短信，手机号会保存在本站，演示时请使用虚构信息。
        </p>
        <label className="mt-6 block text-sm">
          <span className="mb-1.5 block font-medium">姓名</span>
          <input
            className="w-full rounded-xl border border-line bg-slate-50 px-3 py-2.5 text-sm outline-none focus:border-brand focus:bg-white"
            required
            disabled={!interactive}
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </label>
        <label className="mt-4 block text-sm">
          <span className="mb-1.5 block font-medium">手机号</span>
          <input
            className="w-full rounded-xl border border-line bg-slate-50 px-3 py-2.5 text-sm outline-none focus:border-brand focus:bg-white"
            required
            inputMode="numeric"
            placeholder="11位手机号"
            disabled={!interactive}
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
          />
        </label>
        <PasswordField
          label="密码（至少 8 位）"
          required
          value={password}
          onChange={setPassword}
          autoComplete="new-password"
        />
        {error && (
          <div className="mt-4 rounded-xl bg-red-50 px-3 py-2 text-sm text-red-600">
            {error}
          </div>
        )}
        <button
          type="submit"
          disabled={!interactive || loading}
          className="btn-primary mt-6 w-full disabled:opacity-60"
        >
          {loading ? "提交中..." : "注册并登录"}
        </button>
        <p className="mt-4 text-center text-sm text-muted">
          已有账号？
          <Link
            href={"/login?from=" + encodeURIComponent(from)}
            className="ml-1 font-semibold text-brand"
          >
            去登录
          </Link>
        </p>
      </form>
    </section>
  );
}
