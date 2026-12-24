import { NextRequest } from "next/server";
import { requireAdminApi } from "@/lib/api";
import { buildPsiReport, parsePeriod } from "@/lib/psi-report";

export async function GET(req: NextRequest) {
  const { error } = await requireAdminApi();
  if (error) return error;

  const period = parsePeriod(req.nextUrl.searchParams);
  const report = await buildPsiReport(period.start, period.end);

  return Response.json({
    period: {
      label: period.label,
      start: period.start.toISOString(),
      end: period.end.toISOString(),
      month:
        req.nextUrl.searchParams.get("month") ||
        `${period.start.getFullYear()}-${String(period.start.getMonth() + 1).padStart(2, "0")}`,
    },
    ...report,
  });
}
