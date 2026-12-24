import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { returnPath } from "@/lib/return-path";

import SiteLoginForm from "./LoginForm";

export const dynamic = "force-dynamic";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ from?: string }>;
}) {
  const { from } = await searchParams;
  const session = await getSession();
  if (session) redirect(returnPath(from, session.role));

  return (
    <section className="container-page py-16">
      <Suspense fallback={<div className="text-sm text-muted">加载中...</div>}>
        <SiteLoginForm />
      </Suspense>
    </section>
  );
}
