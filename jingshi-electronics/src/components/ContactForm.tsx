"use client";
import { useInteractive } from "@/lib/use-interactive";

import { FormEvent, useState } from "react";
import Link from "next/link";

export function ContactForm({
  initialProduct = "",
}: {
  initialProduct?: string;
}) {
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState("");
  const interactive = useInteractive();
  const [loading, setLoading] = useState(false);
  const [form, setForm] = useState({
    name: "",
    companyName: "",
    phone: "",
    email: "",
    product: initialProduct,
    message: "",
  });

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError("");
    try {
      const res = await fetch("/api/inquiries", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok) {
        setError(data.error || "提交失败，请稍后重试");
        return;
      }
      setSubmitted(true);
    } catch {
      setError("连接中断，无法确认是否提交成功。表单已保留。");
    } finally {
      setLoading(false);
    }
  }

  if (submitted) {
    return (
      <div className="card p-8 text-center">
        <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-emerald-50 text-2xl text-emerald-600">
          ✓
        </div>
        <h3 className="text-xl font-bold">询价已提交</h3>
        <p className="mt-3 text-sm leading-7 text-muted">
          {form.product
            ? "已登记 " + form.product + " 的询价信息。"
            : "已登记您的采购需求。"}
          您可以返回目录查看其他型号。
        </p>
        <button
          type="button"
          className="btn-primary mt-6"
          onClick={() => {
            setSubmitted(false);
            setForm({
              name: "",
              companyName: "",
              phone: "",
              email: "",
              product: "",
              message: "",
            });
          }}
        >
          再提交一条
        </button>
        <Link className="ml-5 text-sm text-brand" href="/products">
          返回产品目录
        </Link>
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} className="card grid gap-4 p-6 sm:p-8">
      <fieldset className="contents" disabled={!interactive || loading}>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field
            label="联系人 *"
            required
            value={form.name}
            onChange={(v) => setForm({ ...form, name: v })}
            placeholder="您的姓名"
          />
          <Field
            label="公司名称"
            value={form.companyName}
            onChange={(v) => setForm({ ...form, companyName: v })}
            placeholder="贵公司名称"
          />
          <Field
            label="联系电话 *"
            type="tel"
            required
            value={form.phone}
            onChange={(v) => setForm({ ...form, phone: v })}
            placeholder="手机或座机"
          />
          <Field
            label="邮箱"
            type="email"
            value={form.email}
            onChange={(v) => setForm({ ...form, email: v })}
            placeholder="name@example.com"
          />
        </div>
        <Field
          label="意向产品"
          value={form.product}
          onChange={(v) => setForm({ ...form, product: v })}
          placeholder="型号或产品名称"
        />
        <label className="block text-sm">
          <span className="mb-1.5 block font-medium text-slate-700">
            需求说明 *
          </span>
          <textarea
            required
            rows={4}
            maxLength={2000}
            value={form.message}
            onChange={(e) => setForm({ ...form, message: e.target.value })}
            placeholder="请描述型号、数量、交期或其他要求"
            className="w-full rounded-xl border border-line bg-slate-50 px-3.5 py-3 text-sm outline-none transition focus:border-brand focus:bg-white focus:ring-4 focus:ring-brand/10"
          />
        </label>
      </fieldset>
      {error && (
        <div
          role="alert"
          className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-600"
        >
          {error}
        </div>
      )}
      <button
        type="submit"
        className="btn-primary mt-2 w-full sm:w-auto"
        disabled={!interactive || loading}
      >
        {loading ? "提交中..." : "提交询价"}
      </button>
      <p className="text-xs leading-6 text-muted">
        带 * 的项目为必填项。请勿在需求中填写密码、支付信息等敏感内容。
      </p>
    </form>
  );
}

function Field({
  label,
  value,
  onChange,
  placeholder,
  required,
  type = "text",
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  required?: boolean;
  type?: string;
}) {
  return (
    <label className="block text-sm">
      <span className="mb-1.5 block font-medium text-slate-700">{label}</span>
      <input
        type={type}
        required={required}
        maxLength={type === "tel" ? 30 : label === "联系人 *" ? 50 : 100}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="w-full rounded-xl border border-line bg-slate-50 px-3.5 py-3 text-sm outline-none transition focus:border-brand focus:bg-white focus:ring-4 focus:ring-brand/10"
      />
    </label>
  );
}
