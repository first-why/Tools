/** 按本地日期生成近 N 天的日期键（YYYY-MM-DD） */
export function lastNDayKeys(days: number) {
  const keys: string[] = [];
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(today);
    d.setDate(d.getDate() - i);
    keys.push(localDateKey(d));
  }
  return keys;
}

export function localDateKey(d: Date) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function formatDayLabel(key: string) {
  const [, m, d] = key.split("-");
  return `${m}/${d}`;
}

export type TrendPoint = {
  date: string;
  label: string;
  orderCount: number;
  orderQty: number;
  stockIn: number;
  stockOut: number;
};

export function buildTrendSeries(
  dayKeys: string[],
  orders: { createdAt: Date; quantity: number }[],
  moves: { createdAt: Date; type: string; quantity: number }[],
): TrendPoint[] {
  const orderCountMap = new Map<string, number>();
  const orderQtyMap = new Map<string, number>();
  const inMap = new Map<string, number>();
  const outMap = new Map<string, number>();

  for (const o of orders) {
    const key = localDateKey(o.createdAt);
    orderCountMap.set(key, (orderCountMap.get(key) || 0) + 1);
    orderQtyMap.set(key, (orderQtyMap.get(key) || 0) + o.quantity);
  }

  for (const m of moves) {
    const key = localDateKey(m.createdAt);
    if (m.type === "in") {
      inMap.set(key, (inMap.get(key) || 0) + m.quantity);
    } else if (m.type === "out") {
      outMap.set(key, (outMap.get(key) || 0) + m.quantity);
    }
  }

  return dayKeys.map((date) => ({
    date,
    label: formatDayLabel(date),
    orderCount: orderCountMap.get(date) || 0,
    orderQty: orderQtyMap.get(date) || 0,
    stockIn: inMap.get(date) || 0,
    stockOut: outMap.get(date) || 0,
  }));
}

export type TopProductRow = {
  name: string;
  model: string;
  inQty: number;
  outQty: number;
};

export function buildTopProducts(
  moves: {
    type: string;
    quantity: number;
    product: { name: string; model: string };
  }[],
  limit = 5,
): TopProductRow[] {
  const map = new Map<string, TopProductRow>();

  for (const m of moves) {
    const key = m.product.model;
    const row = map.get(key) || {
      name: m.product.name,
      model: m.product.model,
      inQty: 0,
      outQty: 0,
    };
    if (m.type === "in") row.inQty += m.quantity;
    if (m.type === "out") row.outQty += m.quantity;
    map.set(key, row);
  }

  return [...map.values()]
    .sort((a, b) => b.outQty + b.inQty - (a.outQty + a.inQty))
    .slice(0, limit);
}
