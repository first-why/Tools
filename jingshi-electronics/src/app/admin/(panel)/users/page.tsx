import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";

import UsersClient from "./UsersClient";

export default async function AdminUsersPage() {
  const session = await getSession();
  if (!session) redirect("/login?from=/admin");

  if (session.role !== "admin") redirect("/admin");

  return <UsersClient />;
}
