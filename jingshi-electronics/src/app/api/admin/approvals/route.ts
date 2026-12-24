import { NextRequest, NextResponse } from "next/server";
import { requireAdminApi } from "@/lib/api";
import { prisma } from "@/lib/prisma";

export async function GET(req: NextRequest) {
  const { error, user } = await requireAdminApi();
  if (error) return error;

  const status = req.nextUrl.searchParams.get("status") || undefined;
  const scope = req.nextUrl.searchParams.get("scope");

  const where =
    user!.role === "admin" && scope !== "mine"
      ? { ...(status ? { status } : {}) }
      : {
          submitterId: user!.id,
          ...(status ? { status } : {}),
        };

  const approvals = await prisma.approvalRequest.findMany({
    where,
    include: {
      submitter: { select: { username: true, name: true } },
      reviewer: { select: { username: true, name: true } },
    },
    orderBy: { createdAt: "desc" },
  });

  return NextResponse.json({ approvals, role: user!.role });
}
