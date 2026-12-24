import Link from "next/link";
import { company, navItems } from "@/data/company";

export function Footer() {
  return (
    <footer className="mt-auto border-t border-slate-800 bg-slate-950 text-slate-300">
      <div className="container-page grid gap-10 py-12 md:grid-cols-[1.4fr_1fr_1fr]">
        <div>
          <div className="mb-4 flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-brand to-accent text-sm font-bold text-white">
              晶世
            </span>
            <div>
              <div className="font-semibold text-white">{company.name}</div>
              <div className="text-xs text-slate-400">{company.nameEn}</div>
            </div>
          </div>
          <p className="max-w-md text-sm leading-7 text-slate-400">
            {company.tagline}
            。产品远销国内外，广泛应用于汽车工业、物联网、智慧照明、医疗、电源、5G
            通信等领域。
          </p>
        </div>

        <div>
          <h3 className="mb-4 text-sm font-semibold tracking-wide text-white">
            网站导航
          </h3>
          <ul className="space-y-2 text-sm">
            {navItems.map((item) => (
              <li key={item.href}>
                <Link href={item.href} className="hover:text-white">
                  {item.label}
                </Link>
              </li>
            ))}
          </ul>
        </div>

        <div>
          <h3 className="mb-4 text-sm font-semibold tracking-wide text-white">
            联系方式
          </h3>
          <ul className="space-y-2 text-sm text-slate-400">
            <li>地址：{company.contact.address}</li>
            {company.contact.phone && (
              <li>
                <a href={`tel:${company.contact.phone}`}>
                  {company.contact.phone}
                </a>
              </li>
            )}
            {company.contact.email && (
              <li>
                <a href={`mailto:${company.contact.email}`}>
                  {company.contact.email}
                </a>
              </li>
            )}
            <li>
              <Link href="/contact" className="font-semibold text-sky-300">
                在线提交询价 →
              </Link>
            </li>
            <li>时间：{company.contact.workTime}</li>
          </ul>
        </div>
      </div>
      <div className="border-t border-slate-800">
        <div className="container-page flex flex-col gap-2 py-5 text-xs text-slate-500 sm:flex-row sm:items-center sm:justify-between">
          <span>
            © {new Date().getFullYear()} {company.name} 版权所有
          </span>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
            <span>诚信 · 合作 · 共赢 · 使命</span>
          </div>
        </div>
      </div>
    </footer>
  );
}
