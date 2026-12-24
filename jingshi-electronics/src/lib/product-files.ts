import { mkdir, readFile, writeFile, unlink } from "node:fs/promises";
import path from "node:path";
import { randomUUID } from "node:crypto";
import sharp from "sharp";
import { BusinessError } from "./services/stock";

const root = path.resolve(process.env.STORAGE_DIR || "storage", "products");
const maxFile = 8 * 1024 * 1024;
const maxBody = maxFile + 128 * 1024;
const names =
  /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}\.(pdf|doc|docx|txt|webp)$/;
export const imagesPath = "/api/product-images/";
export const documents: Record<string, string> = {
  ".pdf": "application/pdf",
  ".txt": "text/plain; charset=utf-8",
  ".doc": "application/msword",
  ".docx":
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
};

export async function uploadForm(req: Request) {
  const contentType = req.headers.get("content-type") || "";
  if (!req.body || !contentType.startsWith("multipart/form-data"))
    throw new BusinessError("请使用文件上传表单");
  const tooLarge = () => new BusinessError("文件不能超过 8 MB");
  if (Number(req.headers.get("content-length")) > maxBody) throw tooLarge();
  const reader = req.body.getReader();
  let total = 0;
  const chunks: Uint8Array[] = [];
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.length;
    if (total > maxBody) {
      await reader.cancel();
      throw tooLarge();
    }
    chunks.push(value);
  }
  const form = await new Response(Buffer.concat(chunks), {
    headers: { "content-type": contentType },
  })
    .formData()
    .catch(() => null);
  const kind = form?.get("kind");
  const file = form?.get("file");
  if (kind !== "image" && kind !== "doc")
    throw new BusinessError("无效的上传类型");
  if (!(file instanceof File) || !file.size)
    throw new BusinessError("请选择非空文件");
  if (file.size > maxFile) throw tooLarge();
  return { kind, file };
}

function documentMatches(ext: string, bytes: Buffer) {
  if (ext === ".pdf") return bytes.subarray(0, 5).toString() === "%PDF-";
  if (ext === ".doc")
    return bytes.subarray(0, 8).toString("hex") === "d0cf11e0a1b11ae1";
  if (ext === ".docx")
    return (
      bytes.subarray(0, 4).toString("hex") === "504b0304" &&
      bytes.includes("word/document.xml")
    );
  return ext === ".txt" && !bytes.includes(0);
}

export async function saveProductFile(file: File, image: boolean) {
  const ext = path.extname(file.name).toLowerCase();
  const bytes = Buffer.from(await file.arrayBuffer());
  let data: Buffer = bytes;
  if (image) {
    try {
      const codec = sharp(bytes, { limitInputPixels: 24_000_000 });
      const metadata = await codec.metadata();
      const allowed: Record<string, string> = {
        ".jpg": "jpeg",
        ".jpeg": "jpeg",
        ".webp": "webp",
        ".png": "png",
        ".gif": "gif",
      };
      if (!allowed[ext] || metadata.format !== allowed[ext]) throw new Error();
      data = await codec
        .rotate()
        .resize(1600, 1600, { fit: "inside", withoutEnlargement: true })
        .webp({ quality: 85 })
        .toBuffer();
    } catch {
      throw new BusinessError(
        "请选择合规的 JPG、PNG、WebP 或 GIF 图片，最多 2400 万像素",
      );
    }
  } else if (!documentMatches(ext, bytes)) {
    throw new BusinessError("请核对文件内容和扩展名，支持 PDF、TXT、DOC、DOCX");
  }
  const key = randomUUID() + (image ? ".webp" : ext);
  await mkdir(root, { recursive: true });
  await writeFile(path.join(root, key), data, { flag: "wx", mode: 0o600 });
  return key;
}

export async function readProductFile(key: string) {
  if (!names.test(key)) return null;
  return readFile(path.join(root, key)).catch(() => null);
}

export async function discardProductFile(key?: string | null) {
  if (key && names.test(key))
    await unlink(path.join(root, key)).catch(() => undefined);
}
