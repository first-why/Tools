import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";

import { isInternalRole } from "@/lib/roles";
import { returnPath } from "@/lib/return-path";
import RegisterForm from "./RegisterForm";

export const dynamic = "force-dynamic";

export default async function RegisterPage({
  searchParams,
}: {
  searchParams: Promise<{ from?: string }>;
}) {
  const { from } = await searchParams;
  const session = await getSession();
  if (session) {
    if (isInternalRole(session.role)) redirect("/admin");
    redirect("/");
  }

  return <RegisterForm from={returnPath(from, "visitor")} />;
}
