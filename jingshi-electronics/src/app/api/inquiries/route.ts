import type { NextRequest } from "next/server";
import { z } from "zod";
import { jsonData, jsonError } from "@/lib/api";
import { prisma } from "@/lib/prisma";

const optional = (max: number) =>
  z
    .string()
    .trim()
    .max(max, "请缩短输入内容")
    .optional()
    .transform((s) => s || null);
const schema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "请填写联系人")
    .max(50, "联系人最多 50 个字符"),
  phone: z
    .string()
    .trim()
    .regex(/^[\d+\-\s()（）]{6,30}$/, "联系电话格式不正确")
    .refine((s) => s.replace(/\D/g, "").length >= 6, "请填写完整的联系电话"),
  email: z
    .union([z.literal(""), z.email().max(100)])
    .optional()
    .transform((s) => s || null),
  product: optional(100),
  companyName: optional(100),
  message: z
    .string()
    .trim()
    .min(1, "请填写需求说明")
    .max(2000, "需求说明最多 2000 个字符"),
});

export async function POST(req: NextRequest) {
  if (Number(req.headers.get("content-length")) > 32 * 1024)
    return jsonError("请缩短询价内容", 413);
  const checked = schema.safeParse(await req.json().catch(() => null));
  if (!checked.success) {
    const issue = checked.error.issues[0];
    return jsonError(
      issue?.path[0] === "email"
        ? "邮箱格式不正确"
        : issue?.code === "invalid_type"
          ? "请填写联系人、电话和需求说明"
          : issue?.message || "请检查表单内容",
    );
  }
  const inquiry = await prisma.inquiry.create({
    data: checked.data,
    select: { id: true },
  });
  return jsonData({ ok: true, id: inquiry.id }, { status: 201 });
}
