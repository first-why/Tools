"use client";

import Link from "next/link";
import { Reveal } from "@/components/Reveal";
import { SectionHeading } from "@/components/SectionHeading";
import { SiteVisual } from "@/components/SiteVisual";
import { serviceItems } from "@/data/visuals";

export function ServiceShowcase() {
  return (
    <section className="bg-white py-16 sm:py-20">
      <div className="container-page">
        <Reveal>
          <SectionHeading
            eyebrow="SERVICES"
            title="服务项目"
            subtitle="从物料清单到按期交付，按项目需求选择服务。"
          />
        </Reveal>

        <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {serviceItems.map((item, index) => (
            <Reveal key={item.title} delay={index * 80}>
              <article className="card-hover group overflow-hidden">
                <div className="relative h-40 overflow-hidden bg-slate-800">
                  <SiteVisual
                    variant={item.variant}
                    title={item.title}
                    className="h-full w-full transition duration-700 group-hover:scale-105"
                  />
                  <div className="absolute bottom-3 left-4 text-xs font-semibold tracking-widest text-white/80">
                    0{index + 1}
                  </div>
                </div>
                <div className="p-5">
                  <h3 className="text-lg font-bold">{item.title}</h3>
                  <p className="mt-2 text-sm leading-7 text-muted">
                    {item.desc}
                  </p>
                </div>
              </article>
            </Reveal>
          ))}
        </div>

        <Reveal delay={120}>
          <div className="mt-8 text-center">
            <Link
              href="/contact"
              className="text-sm font-semibold text-brand hover:underline"
            >
              咨询具体服务方案 →
            </Link>
          </div>
        </Reveal>
      </div>
    </section>
  );
}
