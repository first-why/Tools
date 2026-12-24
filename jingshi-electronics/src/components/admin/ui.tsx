import Link from "next/link";

export function AdminPageHeader({
  title,
  desc,
  actions,
}: {
  title: string;
  desc?: string;
  actions?: React.ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-wrap items-start justify-between gap-3">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          {title}
        </h1>
        {desc && (
          <p className="mt-1.5 max-w-2xl text-sm text-slate-500">{desc}</p>
        )}
      </div>
      {actions}
    </div>
  );
}

export function AdminCard({
  children,
  className = "",
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={`min-w-0 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm sm:p-5 ${className}`}
    >
      {children}
    </div>
  );
}

const statAccents = {
  brand: "bg-blue-500",
  emerald: "bg-emerald-500",
  amber: "bg-amber-500",
  red: "bg-rose-500",
  slate: "bg-slate-500",
} as const;

export function StatCard({
  label,
  value,
  tip,
  href,
  accent = "brand",
}: {
  label: string;
  value: string | number;
  tip?: string;
  href?: string;
  accent?: keyof typeof statAccents;
}) {
  const inner = (
    <div className="h-full min-w-0 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm shadow-slate-200/60 transition group-hover:border-blue-300 sm:p-5">
      <div className="flex items-center gap-2 text-sm font-medium text-slate-600">
        <span
          className={"h-2 w-2 shrink-0 rounded-full " + statAccents[accent]}
        />
        {label}
        {href && (
          <span
            aria-hidden
            className="ml-auto text-slate-400 group-hover:text-brand"
          >
            ↗
          </span>
        )}
      </div>
      <div className="mt-2 break-all text-xl font-semibold tracking-tight text-slate-950 tabular-nums sm:text-2xl xl:text-[1.65rem]">
        {typeof value === "number" ? value.toLocaleString("zh-CN") : value}
      </div>
      {tip && <p className="mt-1 text-xs text-slate-500">{tip}</p>}
    </div>
  );
  return href ? (
    <Link href={href} className="group block min-w-0">
      {inner}
    </Link>
  ) : (
    inner
  );
}

export function FilterTabs({
  value,
  onChange,
  options,
  compact,
}: {
  value: string;
  onChange: (v: string) => void;
  options: { value: string; label: string }[];
  compact?: boolean;
}) {
  return (
    <div className={`flex flex-wrap gap-1.5 ${compact ? "" : "mb-4"}`}>
      {options.map((opt) => (
        <button
          key={opt.value}
          type="button"
          onClick={() => onChange(opt.value)}
          className={`font-medium transition ${
            compact
              ? "rounded-md px-3 py-1.5 text-xs"
              : "rounded-full px-4 py-2 text-sm"
          } ${
            value === opt.value
              ? "bg-brand text-white shadow-sm shadow-brand/20"
              : "bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50"
          }`}
        >
          {opt.label}
        </button>
      ))}
    </div>
  );
}

const badgeStyles: Record<string, string> = {
  pending: "bg-amber-50 text-amber-700 ring-amber-100",
  confirmed: "bg-sky-50 text-sky-700 ring-sky-100",
  shipped: "bg-indigo-50 text-indigo-700 ring-indigo-100",
  completed: "bg-emerald-50 text-emerald-700 ring-emerald-100",
  cancelled: "bg-slate-100 text-slate-600 ring-slate-200",
  new: "bg-brand/10 text-brand ring-brand/10",
  processing: "bg-sky-50 text-sky-700 ring-sky-100",
  done: "bg-emerald-50 text-emerald-700 ring-emerald-100",
  closed: "bg-slate-100 text-slate-600 ring-slate-200",
  planned: "bg-slate-100 text-slate-600 ring-slate-200",
  in_progress: "bg-sky-50 text-sky-700 ring-sky-100",
  approved: "bg-emerald-50 text-emerald-700 ring-emerald-100",
  rejected: "bg-red-50 text-red-700 ring-red-100",
  unpaid: "bg-amber-50 text-amber-700 ring-amber-100",
  partial: "bg-sky-50 text-sky-700 ring-sky-100",
  paid: "bg-emerald-50 text-emerald-700 ring-emerald-100",
};

export function StatusBadge({
  label,
  status,
}: {
  label: string;
  status?: string;
}) {
  const style =
    (status && badgeStyles[status]) ||
    "bg-slate-100 text-slate-600 ring-slate-200";
  return (
    <span
      className={`inline-flex rounded-full px-2.5 py-1 text-xs font-medium ring-1 ring-inset ${style}`}
    >
      {label}
    </span>
  );
}

export function EmptyState({ title, desc }: { title: string; desc?: string }) {
  return (
    <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/50 px-6 py-10 text-center">
      <div className="text-sm font-medium text-slate-600">{title}</div>
      {desc && <p className="mt-1 text-xs text-slate-400">{desc}</p>}
    </div>
  );
}

export function ListRow({
  children,
  className = "",
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={`rounded-xl border border-slate-200 bg-white p-4 transition hover:border-slate-300 hover:shadow-sm ${className}`}
    >
      {children}
    </div>
  );
}

export const fieldClass =
  "w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm outline-none transition focus:border-brand focus:bg-white focus:ring-4 focus:ring-brand/10";

export const btnPrimary =
  "inline-flex items-center justify-center rounded-xl bg-brand px-4 py-2.5 text-sm font-semibold text-white shadow-sm shadow-brand/20 transition hover:bg-brand-dark disabled:opacity-60";

export const btnGhost =
  "inline-flex items-center justify-center rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 transition hover:bg-slate-50";

export const btnDanger =
  "inline-flex items-center justify-center rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-600 transition hover:bg-red-100";
