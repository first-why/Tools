import type { AuthUser } from "@/lib/api";
import type { Prisma } from "@prisma/client";

export async function writeAuditLog(
  user: Pick<AuthUser, "id" | "username" | "name">,
  entry: {
    action: string;
    entity: string;
    targetId?: string | null;
    summary: string;
  },
  tx: Prisma.TransactionClient,
) {
  await tx.auditLog.create({
    data: {
      userId: user.id,
      username: user.username,
      displayName: user.name,
      action: entry.action,
      entity: entry.entity,
      targetId: entry.targetId || null,
      summary: entry.summary,
    },
  });
}
