import { jsonData, requireAdminApi } from "@/lib/api";
import { prisma } from "@/lib/prisma";

export async function GET() {
  const { error } = await requireAdminApi();
  if (error) return error;

  const visitors = await prisma.adminUser.findMany({
    where: { role: "visitor" },
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      name: true,
      phone: true,
      username: true,
      active: true,
      createdAt: true,
    },
  });

  return jsonData({ visitors });
}
