"use client";
import { useInteractive } from "@/lib/use-interactive";

import { useState } from "react";

export function PasswordField({
  label,
  value,
  onChange,
  autoComplete = "current-password",
  required,
  placeholder,
  inputClassName,
}: {
  label?: string;
  value: string;
  onChange: (v: string) => void;
  autoComplete?: string;
  required?: boolean;
  placeholder?: string;
  inputClassName?: string;
}) {
  const interactive = useInteractive();
  const [visible, setVisible] = useState(false);
  const input = (
    <span className="relative block">
      <input
        type={visible ? "text" : "password"}
        disabled={!interactive}
        required={required}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        autoComplete={autoComplete}
        placeholder={placeholder}
        className={
          inputClassName ||
          "w-full rounded-xl border border-line bg-slate-50 px-3 py-2.5 pr-16 text-sm outline-none focus:border-brand focus:bg-white"
        }
      />
      <button
        type="button"
        className="absolute right-2 top-1/2 -translate-y-1/2 rounded-lg px-2 py-1 text-xs font-medium text-slate-500 hover:bg-slate-100 hover:text-slate-800"
        onClick={() => setVisible((v) => !v)}
        aria-label={visible ? "隐藏密码" : "显示密码"}
      >
        {visible ? "隐藏" : "显示"}
      </button>
    </span>
  );

  if (!label) return input;

  return (
    <label className="mt-4 block text-sm">
      <span className="mb-1.5 block font-medium">{label}</span>
      {input}
    </label>
  );
}
