"use client";

import type { TrendPoint, TopProductRow } from "@/lib/dashboard-charts";

const W = 640;
const H = 260;
const PAD = { t: 16, r: 16, b: 36, l: 48 };

function chartWidth() {
  return W - PAD.l - PAD.r;
}

function chartHeight() {
  return H - PAD.t - PAD.b;
}

function niceMax(value: number) {
  if (value <= 0) return 5;
  const exp = Math.pow(10, Math.floor(Math.log10(value)));
  const n = value / exp;
  const step = n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10;
  return step * exp;
}

function yTicks(max: number, count = 4) {
  const step = max / count;
  return Array.from({ length: count + 1 }, (_, i) => Math.round(step * i));
}

function xStep(len: number) {
  if (len <= 7) return 1;
  if (len <= 14) return 2;
  if (len <= 21) return 3;
  return 5;
}

type LineSeries = {
  key: keyof Pick<TrendPoint, "orderCount" | "orderQty">;
  label: string;
  color: string;
};

export function OrderTrendChart({ data }: { data: TrendPoint[] }) {
  const series: LineSeries[] = [
    { key: "orderCount", label: "订单笔数", color: "#0b5fff" },
    { key: "orderQty", label: "订单数量(pcs)", color: "#00b4d8" },
  ];

  const max = niceMax(
    Math.max(...data.map((d) => Math.max(d.orderCount, d.orderQty)), 1),
  );
  const ticks = yTicks(max);
  const cw = chartWidth();
  const ch = chartHeight();
  const step = data.length > 1 ? cw / (data.length - 1) : cw;
  const xEvery = xStep(data.length);

  function y(v: number) {
    return PAD.t + ch - (v / max) * ch;
  }

  return (
    <div className="w-full overflow-x-auto">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="block h-auto w-full"
        role="img"
        aria-label="订单趋势折线图"
      >
        {ticks.map((t) => (
          <g key={t}>
            <line
              x1={PAD.l}
              y1={y(t)}
              x2={W - PAD.r}
              y2={y(t)}
              stroke="#e2e8f0"
              strokeWidth="1"
            />
            <text
              x={PAD.l - 8}
              y={y(t) + 4}
              textAnchor="end"
              fill="#94a3b8"
              fontSize="10"
            >
              {t}
            </text>
          </g>
        ))}
        {data.map((d, i) =>
          i % xEvery === 0 || i === data.length - 1 ? (
            <text
              key={d.date}
              x={PAD.l + i * step}
              y={H - 10}
              textAnchor="middle"
              fill="#94a3b8"
              fontSize="10"
            >
              {d.label}
            </text>
          ) : null,
        )}
        {series.map((s) => {
          const points = data
            .map((d, i) => `${PAD.l + i * step},${y(d[s.key])}`)
            .join(" ");
          return (
            <g key={s.key}>
              <polyline
                fill="none"
                stroke={s.color}
                strokeWidth="2.5"
                strokeLinejoin="round"
                strokeLinecap="round"
                points={points}
              />
              {data.map((d, i) => (
                <circle
                  key={`${s.key}-${d.date}`}
                  cx={PAD.l + i * step}
                  cy={y(d[s.key])}
                  r="3.5"
                  fill={s.color}
                >
                  <title>{`${d.label} ${s.label}: ${d[s.key]}`}</title>
                </circle>
              ))}
            </g>
          );
        })}
        <g transform={`translate(${PAD.l}, ${PAD.t})`}>
          {series.map((s, i) => (
            <g key={s.key} transform={`translate(${i * 120}, 0)`}>
              <line
                x1="0"
                y1="0"
                x2="16"
                y2="0"
                stroke={s.color}
                strokeWidth="3"
              />
              <text x="22" y="4" fill="#64748b" fontSize="11">
                {s.label}
              </text>
            </g>
          ))}
        </g>
      </svg>
    </div>
  );
}

export function StockInOutChart({ data }: { data: TrendPoint[] }) {
  const max = niceMax(
    Math.max(...data.map((d) => Math.max(d.stockIn, d.stockOut)), 1),
  );
  const ticks = yTicks(max);
  const cw = chartWidth();
  const ch = chartHeight();
  const groupW = data.length > 0 ? cw / data.length : cw;
  const barW = Math.min(14, groupW * 0.32);
  const xEvery = xStep(data.length);

  function y(v: number) {
    return PAD.t + ch - (v / max) * ch;
  }

  return (
    <div className="w-full overflow-x-auto">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="block h-auto w-full"
        role="img"
        aria-label="出入库柱状图"
      >
        {ticks.map((t) => (
          <g key={t}>
            <line
              x1={PAD.l}
              y1={y(t)}
              x2={W - PAD.r}
              y2={y(t)}
              stroke="#e2e8f0"
            />
            <text
              x={PAD.l - 8}
              y={y(t) + 4}
              textAnchor="end"
              fill="#94a3b8"
              fontSize="10"
            >
              {t}
            </text>
          </g>
        ))}
        {data.map((d, i) => {
          const cx = PAD.l + i * groupW + groupW / 2;
          const inH = ch - (y(d.stockIn) - PAD.t);
          const outH = ch - (y(d.stockOut) - PAD.t);
          return (
            <g key={d.date}>
              {i % xEvery === 0 || i === data.length - 1 ? (
                <text
                  x={cx}
                  y={H - 10}
                  textAnchor="middle"
                  fill="#94a3b8"
                  fontSize="10"
                >
                  {d.label}
                </text>
              ) : null}
              <rect
                x={cx - barW - 2}
                y={y(d.stockIn)}
                width={barW}
                height={Math.max(inH, d.stockIn > 0 ? 2 : 0)}
                rx="2"
                fill="#10b981"
              >
                <title>{`${d.label} 入库: ${d.stockIn}`}</title>
              </rect>
              <rect
                x={cx + 2}
                y={y(d.stockOut)}
                width={barW}
                height={Math.max(outH, d.stockOut > 0 ? 2 : 0)}
                rx="2"
                fill="#f59e0b"
              >
                <title>{`${d.label} 出库: ${d.stockOut}`}</title>
              </rect>
            </g>
          );
        })}
        <g transform={`translate(${PAD.l}, ${PAD.t})`}>
          <rect x="0" y="-2" width="12" height="12" rx="2" fill="#10b981" />
          <text x="18" y="8" fill="#64748b" fontSize="11">
            入库
          </text>
          <rect x="72" y="-2" width="12" height="12" rx="2" fill="#f59e0b" />
          <text x="90" y="8" fill="#64748b" fontSize="11">
            出库
          </text>
        </g>
      </svg>
    </div>
  );
}

export function TopProductFlowChart({ rows }: { rows: TopProductRow[] }) {
  if (rows.length === 0) {
    return (
      <p className="py-8 text-center text-sm text-slate-500">暂无出入库记录</p>
    );
  }

  const max = niceMax(
    Math.max(...rows.map((r) => Math.max(r.inQty, r.outQty)), 1),
  );
  const barMaxW = 180;

  return (
    <div className="space-y-4">
      {rows.map((row) => (
        <div key={row.model}>
          <div className="mb-1 flex items-center justify-between gap-2 text-sm">
            <span className="truncate font-medium">{row.name}</span>
            <span className="shrink-0 font-mono text-xs text-slate-500">
              {row.model}
            </span>
          </div>
          <div className="space-y-1.5">
            <div className="flex items-center gap-2 text-xs">
              <span className="w-8 text-emerald-600">入库</span>
              <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-100">
                <div
                  className="h-full rounded-full bg-emerald-500"
                  style={{
                    width: `${(row.inQty / max) * barMaxW}px`,
                    maxWidth: "100%",
                  }}
                />
              </div>
              <span className="w-12 text-right tabular-nums text-slate-600">
                {row.inQty}
              </span>
            </div>
            <div className="flex items-center gap-2 text-xs">
              <span className="w-8 text-amber-600">出库</span>
              <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-100">
                <div
                  className="h-full rounded-full bg-amber-500"
                  style={{
                    width: `${(row.outQty / max) * barMaxW}px`,
                    maxWidth: "100%",
                  }}
                />
              </div>
              <span className="w-12 text-right tabular-nums text-slate-600">
                {row.outQty}
              </span>
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

export function ChartSummary({ trend }: { trend: TrendPoint[] }) {
  const totalOrders = trend.reduce((s, d) => s + d.orderCount, 0);
  const totalOrderQty = trend.reduce((s, d) => s + d.orderQty, 0);
  const totalIn = trend.reduce((s, d) => s + d.stockIn, 0);
  const totalOut = trend.reduce((s, d) => s + d.stockOut, 0);

  const items = [
    {
      label: "30天订单",
      value: `${totalOrders} 笔`,
      sub: `${totalOrderQty.toLocaleString()} pcs`,
    },
    { label: "30天入库", value: totalIn.toLocaleString(), sub: "pcs" },
    { label: "30天出库", value: totalOut.toLocaleString(), sub: "pcs" },
    {
      label: "净变动",
      value: (totalIn - totalOut).toLocaleString(),
      sub: "pcs",
      accent: totalIn - totalOut >= 0 ? "text-emerald-600" : "text-amber-600",
    },
  ];

  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
      {items.map((item) => (
        <div
          key={item.label}
          className="rounded-xl border border-slate-100 bg-slate-50/80 px-3 py-2.5"
        >
          <div className="text-xs text-slate-500">{item.label}</div>
          <div
            className={`mt-0.5 text-lg font-bold tabular-nums ${item.accent || "text-slate-900"}`}
          >
            {item.value}
          </div>
          <div className="text-xs text-slate-400">{item.sub}</div>
        </div>
      ))}
    </div>
  );
}
