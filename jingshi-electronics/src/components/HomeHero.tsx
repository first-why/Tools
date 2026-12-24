import Link from "next/link";
import { company } from "@/data/company";
import { ChipBoard } from "./ChipBoard";

export function HomeHero({ models }: { models: string[] }) {
  return (
    <section className="circuit-hero relative isolate overflow-hidden text-white">
      <div className="container-page relative grid items-center gap-2 pb-7 pt-12 sm:pt-16 lg:grid-cols-[1.05fr_0.95fr] lg:py-20">
        <div className="relative z-10 min-w-0">
          <p className="flex items-center gap-3 text-xs font-semibold tracking-[.23em] text-sky-300">
            <span className="h-px w-8 bg-cyan-400" />
            JINGSHI ELECTRONICS
          </p>
          <h1 className="mt-6 text-[clamp(2.35rem,4.1vw,3.8rem)] font-bold leading-[1.22] tracking-tight">
            电子元器件
            <br />
            <span className="text-sky-300">一站式配套服务</span>
          </h1>
          <p className="mt-5 max-w-lg text-sm leading-7 text-slate-300 sm:text-base sm:leading-8">
            {company.shortName}
            为采购和工程团队提供芯片、被动元件与连接器选型支持。输入型号查看参数，或提交物料清单询价。
          </p>
          <form
            role="search"
            action="/products"
            className="mt-7 flex max-w-lg items-center gap-2 rounded-xl bg-white p-1.5 shadow-xl"
          >
            <svg
              className="ml-2 hidden h-5 w-5 shrink-0 text-slate-500 sm:block"
              aria-hidden="true"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
            >
              <circle cx="10" cy="10" r="7" />
              <path d="m15 15 6 6" />
            </svg>
            <input
              name="q"
              aria-label="搜索元器件"
              type="search"
              maxLength={100}
              placeholder="输入型号、品类或封装"
              className="min-w-0 flex-1 rounded-lg px-2 py-2 text-base text-slate-900 outline-brand placeholder:text-slate-500"
            />
            <button className="shrink-0 rounded-lg bg-brand px-5 py-3 text-sm font-semibold text-white transition hover:bg-brand-dark">
              查产品
            </button>
          </form>
          {models.length > 0 && (
            <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-400">
              <span>试试这些型号</span>
              {models.map((model) => (
                <Link
                  key={model}
                  className="font-mono text-sky-200 hover:underline"
                  href={"/products?q=" + encodeURIComponent(model)}
                >
                  {model}
                </Link>
              ))}
            </div>
          )}
          <div className="mt-8 flex items-center gap-6 text-sm font-semibold">
            <Link href="/products" className="text-white hover:text-sky-200">
              全部产品 ↗
            </Link>
            <Link href="/contact" className="text-white hover:text-sky-200">
              提交询价 ↗
            </Link>
          </div>
        </div>
        <div className="pointer-events-none relative -mx-4 -my-2 sm:mx-auto sm:w-full sm:max-w-lg lg:-mx-12 lg:-my-8 lg:w-[124%] lg:max-w-none">
          <ChipBoard />
        </div>
      </div>
    </section>
  );
}
