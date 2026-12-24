import type { NextRequest } from "next/server";
import { jsonData, jsonError, requireAdminApi } from "@/lib/api";
import { reviewApproval } from "@/lib/approval-flow";
import { publicError } from "@/lib/services/stock";

export async function PUT(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { error, user } = await requireAdminApi({ adminOnly: true });
  if (error) return error;
  const { id } = await params;
  const body = await req.json().catch(() => null);
  try {
    const approval = await reviewApproval(
      user,
      id,
      String(body?.action || ""),
      String(body?.comment || "").slice(0, 500),
    );
    return jsonData({ approval });
  } catch (err) {
    return jsonError(publicError(err));
  }
}
