import { NextRequest, NextResponse } from "next/server";
import { requireAdminApi } from "@/lib/api";
import { prisma } from "@/lib/prisma";

export async function GET(req: NextRequest) {
  const { error } = await requireAdminApi();
  if (error) return error;

  const status = req.nextUrl.searchParams.get("status");
  const inquiries = await prisma.inquiry.findMany({
    where: status ? { status } : undefined,
    orderBy: { createdAt: "desc" },
  });
  return NextResponse.json({ inquiries });
}
