import type { NextRequest } from "next/server";
import { jsonData, jsonError, requireAdminApi } from "@/lib/api";
import { matchBom, parseBomText } from "@/lib/bom-parser";
import { prisma } from "@/lib/prisma";

export async function POST(req: NextRequest) {
  const { error } = await requireAdminApi();
  if (error) return error;
  const body = await req.json().catch(() => null);
  if (typeof body?.text !== "string" || !body.text.trim())
    return jsonError("请粘贴 BOM 内容");
  let lines;
  try {
    lines = parseBomText(body.text);
  } catch (err) {
    return jsonError(err instanceof Error ? err.message : "请检查配单格式");
  }
  if (!lines.length) return jsonError("未解析到有效行");
  const products = await prisma.product.findMany({
    select: {
      id: true,
      name: true,
      model: true,
      category: true,
      inventory: { select: { quantity: true } },
    },
    orderBy: { model: "asc" },
  });
  return jsonData(matchBom(lines, products));
}
