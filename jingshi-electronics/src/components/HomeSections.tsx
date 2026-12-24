"use client";

import Link from "next/link";
import { PartnerWebsiteLink } from "@/components/PartnerWebsiteLink";
import { ProductCardImage } from "@/components/ProductCardImage";
import { Reveal } from "@/components/Reveal";
import { SectionHeading } from "@/components/SectionHeading";
import { SiteVisual } from "@/components/SiteVisual";
import { company } from "@/data/company";
import { productLineImages, productLines } from "@/data/visuals";
import type { PublicProduct } from "@/components/ProductsCatalog";

type Partner = {
  id: string;
  name: string;
  nameCn: string;
  website?: string | null;
};

export function HomeSections({
  products,
  partners,
}: {
  products: PublicProduct[];
  partners: Partner[];
}) {
  return (
    <>
      <section className="container-page py-16 sm:py-20">
        <Reveal>
          <SectionHeading
            eyebrow="PRODUCT LINES"
            title="核心产品线"
            subtitle="覆盖被动元件、分立器件到 MOS、IC 集成电路，为客户提供一站式元器件配套。"
          />
        </Reveal>
        <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {productLines.map((item, index) => (
            <Reveal key={item.title} delay={index * 70}>
              <div className="card-hover group overflow-hidden">
                <div className="relative h-36 overflow-hidden bg-slate-800">
                  <SiteVisual
                    variant={productLineImages[index] ?? productLineImages[0]}
                    title={item.title}
                    className="h-full w-full transition duration-700 group-hover:scale-105"
                  />
                  <div className="absolute bottom-3 left-4 text-xs font-semibold tracking-widest text-white/90">
                    0{index + 1}
                  </div>
                </div>
                <div className="p-5">
                  <h3 className="text-lg font-bold">{item.title}</h3>
                  <p className="mt-2 text-sm leading-7 text-muted">
                    {item.desc}
                  </p>
                </div>
              </div>
            </Reveal>
          ))}
        </div>
      </section>

      <section className="bg-white py-16 sm:py-20">
        <div className="container-page">
          <Reveal>
            <div className="flex flex-wrap items-end justify-between gap-4">
              <SectionHeading
                eyebrow="FEATURED PRODUCTS"
                title="精选产品展示"
                subtitle="查看元器件的型号、封装和应用方向，按型号询价。"
              />
              <Link
                href="/products"
                className="text-sm font-semibold text-brand hover:underline"
              >
                查看全部产品 →
              </Link>
            </div>
          </Reveal>
          <div className="mt-10 grid gap-5 md:grid-cols-2 lg:grid-cols-3">
            {products.slice(0, 6).map((product, index) => (
              <Reveal key={product.id} delay={index * 60}>
                <article className="card-hover group flex flex-col overflow-hidden">
                  <ProductCardImage
                    category={product.category}
                    alt={product.name}
                    imageUrl={product.imageUrl}
                    className="h-44"
                  />
                  <div className="flex flex-1 flex-col p-6">
                    <div className="text-xs font-medium text-brand">
                      {product.category}
                    </div>
                    <h3 className="mt-2 text-lg font-bold">
                      <Link
                        href={
                          "/products?q=" + encodeURIComponent(product.model)
                        }
                        className="hover:text-brand"
                      >
                        {product.name}
                      </Link>
                    </h3>
                    <div className="mt-1 font-mono text-sm text-slate-500">
                      {product.model}
                    </div>
                    <p className="mt-3 flex-1 text-sm leading-7 text-muted">
                      {product.highlight}
                    </p>
                    {product.package && (
                      <div className="mt-4 inline-flex w-fit rounded-full bg-slate-100 px-3 py-1 text-xs text-slate-600">
                        封装 {product.package}
                      </div>
                    )}
                  </div>
                </article>
              </Reveal>
            ))}
            {products.length === 0 && (
              <div className="card col-span-full p-8 text-center text-muted">
                当前暂无已发布产品，可以直接提交询价。
              </div>
            )}
          </div>
        </div>
      </section>

      <section className="container-page py-16 sm:py-20">
        <Reveal>
          <SectionHeading
            eyebrow="ADVANTAGES"
            title="企业优势"
            subtitle="完善的质量管理，从生产至发货的每一个环节都严格遵从标准，确保产品精密性与耐用性。"
          />
        </Reveal>
        <div className="mt-10 grid gap-4 md:grid-cols-2">
          {company.advantages.map((item, index) => (
            <Reveal key={item.code} delay={index * 70}>
              <div className="card flex gap-4 p-6">
                <div className="text-2xl font-bold text-brand/30">
                  {item.code}
                </div>
                <div>
                  <h3 className="text-lg font-bold">{item.title}</h3>
                  <p className="mt-2 text-sm leading-7 text-muted">
                    {item.desc}
                  </p>
                </div>
              </div>
            </Reveal>
          ))}
        </div>
      </section>

      <section className="bg-slate-950 py-16 text-white sm:py-20">
        <div className="container-page">
          <Reveal>
            <SectionHeading
              eyebrow="PARTNERS"
              title="合作品牌"
              subtitle="携手国内外知名元器件品牌，为客户提供可靠货源与专业选型支持。"
            />
          </Reveal>
          <div className="mt-10 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
            {partners.map((p, index) => (
              <Reveal key={p.id} delay={index * 40}>
                <div className="rounded-2xl border border-white/10 bg-white/5 px-4 py-6 text-center transition hover:border-white/25 hover:bg-white/10">
                  <div className="text-sm font-semibold tracking-wide">
                    {p.name}
                  </div>
                  <div className="mt-1 text-xs text-slate-400">{p.nameCn}</div>
                  {p.website && (
                    <div className="mt-3">
                      <PartnerWebsiteLink website={p.website} variant="dark" />
                    </div>
                  )}
                </div>
              </Reveal>
            ))}
          </div>
          <Reveal delay={100}>
            <div className="mt-8 text-center">
              <Link
                href="/partners"
                className="text-sm text-sky-300 hover:underline"
              >
                了解合作伙伴详情 →
              </Link>
            </div>
          </Reveal>
        </div>
      </section>

      <section className="container-page py-16 sm:py-20">
        <Reveal>
          <div className="overflow-hidden rounded-[2rem] bg-gradient-to-br from-brand via-blue-700 to-slate-900 px-8 py-12 text-white sm:px-12">
            <div className="max-w-2xl">
              <h2 className="text-2xl font-bold sm:text-3xl">
                竭诚欢迎国内外采购商来电洽谈
              </h2>
              <p className="mt-4 text-sm leading-8 text-sky-100 sm:text-base">
                在兴业的道路上，晶世电子愿与您携手共创大业。告诉我们您的型号与数量需求，我们将尽快回复。
              </p>
              <div className="mt-8 flex flex-wrap gap-3">
                <Link
                  href="/contact"
                  className="btn-primary bg-white text-brand"
                >
                  提交询价需求
                </Link>
                <Link href="/about" className="btn-secondary">
                  了解企业文化
                </Link>
              </div>
            </div>
          </div>
        </Reveal>
      </section>
    </>
  );
}
