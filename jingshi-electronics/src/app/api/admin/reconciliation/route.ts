import { requireAdminApi } from "@/lib/api";
import { buildReconciliationSummary } from "@/lib/psi-report";

export async function GET() {
  const { error } = await requireAdminApi();
  if (error) return error;

  const data = await buildReconciliationSummary();
  return Response.json(data);
}
