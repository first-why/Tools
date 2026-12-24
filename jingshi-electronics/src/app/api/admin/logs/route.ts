import { NextRequest } from "next/server";
import { requireAdminApi } from "@/lib/api";
import { prisma } from "@/lib/prisma";

export async function GET(req: NextRequest) {
  const { error } = await requireAdminApi({ adminOnly: true });
  if (error) return error;

  const limit = Math.min(
    Number(req.nextUrl.searchParams.get("limit") || 100),
    500,
  );

  const logs = await prisma.auditLog.findMany({
    orderBy: { createdAt: "desc" },
    take: limit,
  });

  return Response.json({ logs });
}
