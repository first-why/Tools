export function getMutationFeedback(
  res: Response,
  data: Record<string, unknown>,
) {
  if (res.status === 202) {
    return {
      ok: true as const,
      pending: true as const,
      message: (data.message as string) || "已提交审批，等待管理员通过后生效",
    };
  }
  if (!res.ok) {
    return {
      ok: false as const,
      message: (data.error as string) || "操作失败",
    };
  }
  return { ok: true as const, pending: false as const, message: null };
}

export function toDateInput(value?: string | null) {
  if (!value) return "";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "";
  return d.toISOString().slice(0, 10);
}
