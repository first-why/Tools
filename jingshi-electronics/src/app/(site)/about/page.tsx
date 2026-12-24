import type { Metadata } from "next";
import { PageBanner } from "@/components/PageBanner";
import { SectionHeading } from "@/components/SectionHeading";
import { company } from "@/data/company";
import { siteImages } from "@/data/visuals";

export const metadata: Metadata = {
  title: "关于公司",
  description: `${company.name}公司简介、企业文化、企业理念与核心优势。`,
};

export default function AboutPage() {
  return (
    <>
      <PageBanner
        eyebrow="ABOUT US"
        title="关于公司"
        desc={company.description}
        variant={siteImages.aboutBanner}
      />

      <section className="container-page py-14 sm:py-16">
        <SectionHeading title="公司简介" subtitle={company.mission} />
        <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[
            ["成立时间", company.founded],
            ["所在地区", company.location],
            ["业务范围", "研发生产 + 代理销售"],
            ["服务模式", "一站式配套"],
          ].map(([k, v]) => (
            <div key={k} className="card p-5">
              <div className="text-xs text-muted">{k}</div>
              <div className="mt-2 font-semibold">{v}</div>
            </div>
          ))}
        </div>
        <div className="mt-8 card p-6">
          <h3 className="font-bold">应用领域</h3>
          <div className="mt-4 flex flex-wrap gap-2">
            {company.applications.map((item) => (
              <span
                key={item}
                className="rounded-full bg-brand/5 px-3 py-1.5 text-sm text-brand"
              >
                {item}
              </span>
            ))}
          </div>
        </div>
      </section>

      <section className="bg-white py-14 sm:py-16">
        <div className="container-page">
          <SectionHeading
            title="企业文化"
            subtitle="诚信铸就品质，创新引领未来。"
          />
          <div className="mt-8 grid gap-4 md:grid-cols-2 lg:grid-cols-4">
            <CultureCard title="企业愿景" items={[company.culture.vision]} />
            <CultureCard
              title="核心价值观"
              items={[...company.culture.values]}
            />
            <CultureCard
              title="发展方向"
              items={[...company.culture.strategy]}
            />
            <CultureCard title="使命目标" items={[...company.culture.goals]} />
          </div>
          <div className="mt-4 flex flex-wrap gap-2">
            {company.culture.spirit.map((item) => (
              <span
                key={item}
                className="rounded-xl border border-line bg-slate-50 px-4 py-2 text-sm font-medium"
              >
                {item}
              </span>
            ))}
          </div>
        </div>
      </section>

      <section className="container-page py-14 sm:py-16">
        <SectionHeading title="企业理念" />
        <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          {company.philosophy.map((item, index) => (
            <div key={item.title} className="card p-5">
              <div className="text-xs text-brand">0{index + 1}</div>
              <h3 className="mt-2 text-lg font-bold">{item.title}</h3>
              <p className="mt-2 text-sm leading-7 text-muted">{item.desc}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="bg-white py-14 sm:py-16">
        <div className="container-page">
          <SectionHeading title="我们的优势" />
          <div className="mt-8 grid gap-4 md:grid-cols-2">
            {company.advantages.map((item) => (
              <div key={item.code} className="card p-6">
                <div className="text-sm font-semibold text-brand">
                  {item.code} {item.title}
                </div>
                <p className="mt-3 text-sm leading-7 text-muted">{item.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="container-page py-14 sm:py-16">
        <SectionHeading title="核心技术" />
        <div className="mt-8 grid gap-4 lg:grid-cols-3">
          {company.coreTech.map((item) => (
            <div key={item.title} className="card p-6">
              <h3 className="text-lg font-bold">{item.title}</h3>
              <p className="mt-3 text-sm leading-7 text-muted">{item.desc}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="bg-slate-950 py-14 text-white sm:py-16">
        <div className="container-page grid gap-10 lg:grid-cols-2">
          <div>
            <SectionHeading
              title="配套服务"
              subtitle="在选型阶段确认规格、数量及包装要求，采购阶段跟进备货和交付。"
            />
            <div className="mt-8 card border-white/10 bg-white/5 p-6">
              <h3 className="text-lg font-bold text-white">
                {company.team.title}
              </h3>
              <p className="mt-3 text-sm leading-8 text-slate-300">
                {company.team.desc}
              </p>
            </div>
          </div>
          <div>
            <h3 className="text-xl font-bold">应用领域</h3>
            <ul className="mt-6 grid grid-cols-2 gap-3">
              {company.applications.map((application) => (
                <li
                  className="rounded-xl border border-white/15 p-4 text-sky-100"
                  key={application}
                >
                  {application}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>
    </>
  );
}

function CultureCard({ title, items }: { title: string; items: string[] }) {
  return (
    <div className="card p-6">
      <h3 className="font-bold">{title}</h3>
      <ul className="mt-4 space-y-2 text-sm text-muted">
        {items.map((item) => (
          <li key={item} className="flex items-start gap-2">
            <span className="mt-1 h-1.5 w-1.5 rounded-full bg-brand" />
            {item}
          </li>
        ))}
      </ul>
    </div>
  );
}
