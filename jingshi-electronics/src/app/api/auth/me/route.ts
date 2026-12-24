import { jsonData } from "@/lib/api";
import { getSession } from "@/lib/auth";

export async function GET() {
  return jsonData({ user: await getSession() });
}
