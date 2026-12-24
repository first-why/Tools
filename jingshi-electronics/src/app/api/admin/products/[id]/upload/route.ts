import { jsonData, jsonError, requireAdminApi } from "@/lib/api";
import { prisma } from "@/lib/prisma";
import {
  imagesPath,
  saveProductFile,
  uploadForm,
  discardProductFile,
} from "@/lib/product-files";
import { publicError } from "@/lib/services/stock";
import { writeAuditLog } from "@/lib/audit-log";

export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { error, user } = await requireAdminApi({ adminOnly: true });
  if (error) return error;
  const { id } = await params;
  const existing = await prisma.product.findUnique({
    where: { id },
    select: { docFile: true, imageUrl: true, model: true, updatedAt: true },
  });
  if (!existing) return jsonError("产品不存在", 404);
  let key: string | undefined;
  try {
    const { kind, file } = await uploadForm(req);
    const image = kind === "image";
    key = await saveProductFile(file, image);
    const url = image ? imagesPath + key : "/api/docs/" + id;
    const data = image ? { imageUrl: url } : { docFile: key };
    const product = await prisma.$transaction(async (tx) => {
      const saved = await tx.product.update({
        where: { id, updatedAt: existing.updatedAt },
        data,
      });
      await writeAuditLog(
        user,
        {
          entity: "product",
          action: "update",
          targetId: id,
          summary: (image ? "更新封面 · " : "更新规格书 · ") + existing.model,
        },
        tx,
      );
      return saved;
    });
    const old = image
      ? existing.imageUrl?.startsWith(imagesPath)
        ? existing.imageUrl.slice(imagesPath.length)
        : null
      : existing.docFile;
    await discardProductFile(old);
    return jsonData({ product, path: url });
  } catch (err) {
    await discardProductFile(key);
    return jsonError(publicError(err));
  }
}
