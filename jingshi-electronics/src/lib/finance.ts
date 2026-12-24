export function calcPaymentStatus(
  amount: number | null | undefined,
  paidAmount: number,
) {
  const total = amount ?? 0;
  const paid = paidAmount || 0;
  if (total <= 0) return paid > 0 ? "partial" : "unpaid";
  if (paid >= total - 0.001) return "paid";
  if (paid > 0) return "partial";
  return "unpaid";
}

export function formatMoney(value: number | null | undefined) {
  if (value == null || !Number.isFinite(value)) return "—";
  return value.toLocaleString("zh-CN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

export function unpaidAmount(
  amount: number | null | undefined,
  paidAmount: number,
) {
  const total = amount ?? 0;
  return Math.max(0, Math.round((total - (paidAmount || 0)) * 100) / 100);
}
