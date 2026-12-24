import { NextRequest } from "next/server";
import { jsonError, requireAdminApi } from "@/lib/api";
import { csvResponse } from "@/lib/csv-export";
import { exportCsv } from "@/lib/services/export-data";

export async function GET(req: NextRequest) {
  const type = req.nextUrl.searchParams.get("type") || "";
  const month = req.nextUrl.searchParams.get("month");

  if (type === "logs") {
    const { error } = await requireAdminApi({ adminOnly: true });
    if (error) return error;
  } else {
    const { error } = await requireAdminApi();
    if (error) return error;
  }

  if (!type) return jsonError("请指定导出类型 type");

  try {
    const csv = await exportCsv(type, month);
    const suffix = month ? `-${month}` : "";
    return csvResponse(`jingshi-${type}${suffix}.csv`, csv);
  } catch {
    return jsonError("导出失败，请检查导出类型或重试");
  }
}
