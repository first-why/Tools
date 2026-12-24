import type { Metadata } from "next";
import { ContactForm } from "@/components/ContactForm";
import { company } from "@/data/company";

export const metadata: Metadata = {
  title: "联系我们",
  description: "联系晶世电子，获取电子元器件选型与询价支持。",
};

export default async function ContactPage({
  searchParams,
}: {
  searchParams: Promise<{ product?: string | string[] }>;
}) {
  const { product } = await searchParams;
  const model = typeof product === "string" ? product.trim().slice(0, 100) : "";
  const { address, phone, email, workTime } = company.contact;
  return (
    <section className="container-page grid items-start gap-7 py-9 sm:py-14 lg:grid-cols-[.84fr_1.16fr] lg:gap-16 lg:py-20">
      <div className="lg:pt-4">
        <p className="text-xs font-semibold tracking-[.22em] text-brand">
          CONTACT
        </p>
        <h1 className="mt-3 text-3xl font-bold sm:text-4xl">提交询价</h1>
        <p className="mt-4 max-w-md text-sm leading-7 text-slate-600 sm:text-base">
          {model
            ? "已带入所选型号。请核对封装，并补充采购数量和期望交期。"
            : "请留下需要配套的型号、数量和期望交期。多种物料可逐行填写。"}
        </p>
        <div className="mt-8 hidden space-y-2 border-t border-line pt-7 text-sm leading-6 text-slate-600 lg:block">
          <h2 className="text-base font-semibold text-slate-900">
            {company.name}
          </h2>
          <p>{address}</p>
          <p>{workTime}</p>
          {phone && (
            <p>
              <a className="text-brand" href={"tel:" + phone}>
                {phone}
              </a>
            </p>
          )}
          {email && (
            <p>
              <a className="text-brand" href={"mailto:" + email}>
                {email}
              </a>
            </p>
          )}
        </div>
      </div>
      <ContactForm key={model} initialProduct={model} />
    </section>
  );
}
