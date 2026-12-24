import path from "node:path";
import { jsonError } from "@/lib/api";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { documents, readProductFile } from "@/lib/product-files";
import { parseJsonArray, parseSpecs } from "@/lib/utils";
import { company } from "@/data/company";

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  if (!(await getSession())) return jsonError("请先登录后再下载资料", 401);
  const { id } = await params;
  const product = await prisma.product.findFirst({
    where: { id, published: true },
  });
  if (!product) return jsonError("资料不存在", 404);

  const ext = product.docFile ? path.extname(product.docFile) : ".txt";
  const mime = documents[ext];
  if (!mime) return jsonError("该资料暂时不可用", 404);
  const file = product.docFile ? await readProductFile(product.docFile) : null;
  if (product.docFile && !file)
    return jsonError("规格书缺失，请联系管理员重新上传", 404);
  const filename = encodeURIComponent(
    product.model.replace(/[\\/\r\n]/g, "-") + "-datasheet" + ext,
  );
  const text = [
    company.name + " · 产品资料",
    "",
    "名称　" + product.name,
    "型号　" + product.model,
    "分类　" + product.category,
    "封装　" + (product.packageType || "—"),
    "简介　" + (product.highlight || product.description || "—"),
    "",
    ...parseSpecs(product.specsJson).map((s) => s.label + "    " + s.value),
    ...parseJsonArray(product.featuresJson).map((s) => "· " + s),
    "",
    "本文件由产品目录自动生成。选型请核对原厂规格书。",
  ].join("\r\n");
  return new Response(file ? new Uint8Array(file) : "\uFEFF" + text, {
    headers: {
      "Content-Type": mime,
      "Content-Disposition": "attachment; filename*=UTF-8''" + filename,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
