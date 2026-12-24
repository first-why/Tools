import { redirect } from "next/navigation";
import { AdminShell } from "@/components/admin/AdminShell";
import { getSession } from "@/lib/auth";
import { isInternalRole } from "@/lib/roles";

export default async function AdminPanelLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await getSession();
  if (!session) redirect("/login?from=/admin");

  const user = session;
  if (!isInternalRole(user.role)) {
    redirect("/");
  }

  return (
    <AdminShell username={user.username} name={user.name} role={user.role}>
      {children}
    </AdminShell>
  );
}
