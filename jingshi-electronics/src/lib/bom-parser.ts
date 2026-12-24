export type BomLine = {
  lineNo: number;
  raw: string;
  model: string;
  quantity: number;
};
type Part = {
  id: string;
  name: string;
  model: string;
  category: string;
  inventory: { quantity: number } | null;
};
const key = (text: string) => text.normalize("NFKC").toUpperCase().trim();

export function parseBomText(text: string): BomLine[] {
  if (text.length > 100000) throw new Error("单次配单最多 10 万个字符");
  const lines: BomLine[] = [];
  for (const [index, raw] of text.split(/\r?\n/).entries()) {
    const line = raw.trim();
    if (!line || line.startsWith("#")) continue;
    const [model, amount] = line.split(/(?:\s*[,，\t]\s*|\s+)/, 2);
    if (
      !lines.length &&
      /^(?:型号|物料编码|MODEL|MPN)$/i.test(model) &&
      /^(?:数量|需求数量|QTY|QUANTITY)$/i.test(amount)
    )
      continue;
    const quantity = amount === undefined ? 1 : Number(amount);
    if (
      !model ||
      model.length > 100 ||
      !Number.isSafeInteger(quantity) ||
      quantity < 1 ||
      quantity > 2147483647
    ) {
      throw new Error(
        "第 " + (index + 1) + " 行格式有误，请填写有效型号与正整数数量",
      );
    }
    lines.push({ lineNo: index + 1, raw: line, model, quantity });
    if (lines.length > 500) throw new Error("一次最多匹配 500 行，请分批提交");
  }
  return lines;
}

export function matchBom(lines: BomLine[], products: Part[]) {
  const remaining = new Map<string, number>();
  const parts = products.map((p) => ({
    ...p,
    code: key(p.model),
    label: key(p.name),
  }));
  const matches = new Map<string, typeof parts>();
  const items = lines.map((line) => {
    const q = key(line.model);
    if (!matches.has(q)) {
      const exact = parts.filter((p) => p.code === q);
      matches.set(
        q,
        exact.length
          ? exact
          : parts.filter((p) => p.code.includes(q) || p.label.includes(q)),
      );
    }
    const candidates = matches.get(q)!;
    const part = candidates.length === 1 ? candidates[0] : null;
    const stock = part
      ? (remaining.get(part.id) ?? part.inventory?.quantity ?? 0)
      : 0;
    const shortage = Math.max(0, line.quantity - stock);
    // The same SKU can appear several times on one sheet. Only the unallocated
    // amount is available to later rows. This preview never writes inventory.
    if (part) remaining.set(part.id, Math.max(0, stock - line.quantity));
    return {
      ...line,
      matched: part
        ? {
            id: part.id,
            model: part.model,
            category: part.category,
            name: part.name,
            stock,
          }
        : null,
      candidates: part ? [] : candidates.slice(0, 4).map((p) => p.model),
      shortage,
      ok: !!part && !shortage,
    };
  });
  return {
    items,
    summary: {
      total: items.length,
      matched: items.filter((i) => i.matched).length,
      shortage: items.filter((i) => !i.ok).length,
    },
  };
}
