"use client";

import Link from "next/link";
import { PartnerWebsiteLink } from "@/components/PartnerWebsiteLink";
import { Reveal } from "@/components/Reveal";
import { SectionHeading } from "@/components/SectionHeading";
import { SiteVisual } from "@/components/SiteVisual";
import { productLineImages } from "@/data/visuals";

type Partner = {
  id: string;
  name: string;
  nameCn: string;
  website?: string | null;
  remark?: string | null;
};

export function PartnersGrid({ partners }: { partners: Partner[] }) {
  return (
    <section className="container-page py-14 sm:py-16">
      <Reveal>
        <SectionHeading
          title="品牌矩阵"
          subtitle="品牌信息由后台维护，修改后官网自动同步。"
        />
      </Reveal>
      <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {partners.map((partner, index) => (
          <Reveal key={partner.id} delay={(index % 6) * 60}>
            <div className="card-hover group flex h-full flex-col overflow-hidden">
              <div className="relative h-32 overflow-hidden bg-slate-800">
                <SiteVisual
                  variant={productLineImages[index % productLineImages.length]}
                  title={partner.nameCn}
                  className="h-full w-full transition duration-700 group-hover:scale-105"
                />
                <div className="absolute bottom-3 left-4 text-xs font-semibold tracking-widest text-white/85">
                  {String(index + 1).padStart(2, "0")}
                </div>
                <div className="absolute bottom-3 right-4 text-sm font-bold text-white">
                  {partner.name}
                </div>
              </div>
              <div className="flex flex-1 flex-col p-6">
                <h3 className="text-lg font-bold">{partner.nameCn}</h3>
                <p className="mt-2 flex-1 text-sm leading-7 text-muted">
                  {partner.remark || "合作品牌 · 元器件供应配套"}
                </p>
                {partner.website ? (
                  <div className="mt-4 border-t border-line pt-4">
                    <PartnerWebsiteLink
                      website={partner.website}
                      variant="brand"
                    />
                  </div>
                ) : (
                  <p className="mt-4 border-t border-line pt-4 text-xs text-slate-400">
                    官网链接待补充
                  </p>
                )}
              </div>
            </div>
          </Reveal>
        ))}
        {partners.length === 0 && (
          <div className="card col-span-full p-8 text-center text-muted">
            暂无品牌信息，欢迎提交配套需求。
          </div>
        )}
      </div>

      <Reveal delay={120}>
        <div className="mt-12 overflow-hidden rounded-[1.75rem] bg-slate-950 px-8 py-10 text-white">
          <h2 className="text-2xl font-bold">成为我们的合作伙伴</h2>
          <p className="mt-3 max-w-2xl text-sm leading-8 text-slate-300">
            如果您是品牌方、渠道商或终端采购，欢迎与晶世电子建立长期合作关系。
          </p>
          <Link href="/contact" className="btn-primary mt-6 inline-flex">
            联系商务合作
          </Link>
        </div>
      </Reveal>
    </section>
  );
}
