export function parseJsonArray(value: string | null | undefined): string[] {
  if (!value) return [];
  try {
    const parsed = JSON.parse(value);
    return Array.isArray(parsed) ? parsed.map(String) : [];
  } catch {
    return [];
  }
}

export function parseSpecs(
  value: string | null | undefined,
): { label: string; value: string }[] {
  if (!value) return [];
  try {
    const parsed = JSON.parse(value);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item) => item && typeof item === "object")
      .map((item) => ({
        label: String((item as { label?: string }).label || ""),
        value: String((item as { value?: string }).value || ""),
      }))
      .filter((item) => item.label || item.value);
  } catch {
    return [];
  }
}

export function toJson(value: unknown) {
  return JSON.stringify(value ?? []);
}

export const PRODUCTION_STATUS = [
  { value: "planned", label: "计划中" },
  { value: "in_progress", label: "生产中" },
  { value: "completed", label: "已完成" },
  { value: "cancelled", label: "已取消" },
] as const;

export const INQUIRY_STATUS = [
  { value: "new", label: "新询价" },
  { value: "processing", label: "跟进中" },
  { value: "done", label: "已成交" },
  { value: "closed", label: "已关闭" },
] as const;

export const ORDER_STATUS = [
  { value: "pending", label: "待确认" },
  { value: "confirmed", label: "已确认" },
  { value: "shipped", label: "已发货" },
  { value: "completed", label: "已完成" },
  { value: "cancelled", label: "已取消" },
] as const;

export const PURCHASE_STATUS = [
  { value: "pending", label: "待收货" },
  { value: "received", label: "已入库" },
  { value: "cancelled", label: "已取消" },
] as const;

export const PAYMENT_STATUS = [
  { value: "unpaid", label: "未结清" },
  { value: "partial", label: "部分结清" },
  { value: "paid", label: "已结清" },
] as const;

export function statusLabel(
  list: readonly { value: string; label: string }[],
  value: string,
) {
  return list.find((item) => item.value === value)?.label || value;
}

/** 补全协议并规范化合作品牌官网链接 */
export function normalizeWebsiteUrl(raw: string | null | undefined) {
  const value = String(raw || "").trim();
  if (!value) return null;
  if (/^https?:\/\//i.test(value)) return value;
  return `https://${value.replace(/^\/+/, "")}`;
}

/** 从官网链接提取可读域名，用于展示 */
export function websiteHost(raw: string | null | undefined) {
  const url = normalizeWebsiteUrl(raw);
  if (!url) return null;
  try {
    return new URL(url).host.replace(/^www\./i, "");
  } catch {
    return raw?.trim() || null;
  }
}
