import { jsonError } from "@/lib/api";
import { prisma } from "@/lib/prisma";
import { imagesPath, readProductFile } from "@/lib/product-files";

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ file: string }> },
) {
  const { file } = await params;
  const product =
    file.endsWith(".webp") &&
    (await prisma.product.findFirst({
      where: { published: true, imageUrl: imagesPath + file },
      select: { id: true },
    }));
  const data = product && (await readProductFile(file));
  if (!data) return jsonError("产品图片不存在", 404);
  return new Response(new Uint8Array(data), {
    headers: {
      "Content-Type": "image/webp",
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "public, max-age=300",
    },
  });
}
