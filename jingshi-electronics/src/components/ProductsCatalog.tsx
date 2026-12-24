"use client";
import { useInteractive } from "@/lib/use-interactive";

import { useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { ProductCardImage } from "@/components/ProductCardImage";
import { Reveal } from "@/components/Reveal";
import { SectionHeading } from "@/components/SectionHeading";

export type PublicProduct = {
  id: string;
  name: string;
  model: string;
  category: string;
  package?: string;
  highlight?: string;
  imageUrl?: string;
  hasDoc?: boolean;
  specs?: { label: string; value: string }[];
  features?: string[];
};

export function ProductsCatalog({
  products,
  loggedIn,
}: {
  products: PublicProduct[];
  loggedIn: boolean;
}) {
  const categories = useMemo(() => {
    const set = new Set(products.map((p) => p.category));
    return ["全部", ...Array.from(set)];
  }, [products]);

  const interactive = useInteractive();
  const params = useSearchParams();
  const [query, setQuery] = useState(() =>
    (params.get("q") ?? "").slice(0, 100),
  );
  const [active, setActive] = useState(
    () =>
      categories.find((category) => category === params.get("category")) ??
      "全部",
  );

  function update(q: string, category: string) {
    setQuery(q);
    setActive(category);
    const url = new URL(window.location.href);
    if (q) url.searchParams.set("q", q);
    else url.searchParams.delete("q");
    if (category === "全部") url.searchParams.delete("category");
    else url.searchParams.set("category", category);
    window.history.replaceState(null, "", url.pathname + url.search);
  }
  const returnParams = new URLSearchParams();
  if (query) returnParams.set("q", query);
  if (active !== "全部") returnParams.set("category", active);
  const returnUrl =
    "/products" + (returnParams.size ? "?" + returnParams.toString() : "");

  const filtered = useMemo(() => {
    const terms = query
      .normalize("NFKC")
      .toLowerCase()
      .trim()
      .split(/\s+/)
      .filter(Boolean);
    return products.filter((p) => {
      if (active !== "全部" && p.category !== active) return false;
      const values = [
        p.name,
        p.model,
        p.category,
        p.package,
        p.highlight,
        ...(p.features ?? []),
      ]
        .join(" ")
        .normalize("NFKC")
        .toLowerCase();
      return terms.every((term) => values.includes(term));
    });
  }, [active, products, query]);

  return (
    <section className="container-page py-8 sm:py-10">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex w-full max-w-xl items-center rounded-xl border border-slate-300 bg-white px-4 focus-within:border-brand">
          <svg
            width="20"
            height="20"
            aria-hidden
            viewBox="0 0 24 24"
            stroke="currentColor"
            fill="none"
            className="shrink-0 text-slate-500"
            strokeWidth="2"
          >
            <circle cx="10" cy="10" r="7" />
            <path d="m15 15 6 6" />
          </svg>
          <input
            disabled={!interactive}
            type="search"
            aria-label="搜索产品"
            className="min-w-0 flex-1 bg-transparent px-3 py-3 text-base outline-none"
            placeholder="搜索型号、分类、封装或应用"
            value={query}
            maxLength={100}
            onChange={(e) => update(e.target.value, active)}
          />
        </div>
        <div className="flex items-center gap-4 text-sm">
          <span className="text-slate-600" role="status">
            找到 {filtered.length} 个型号
          </span>
          {(query || active !== "全部") && (
            <button
              type="button"
              className="font-medium text-brand"
              onClick={() => update("", "全部")}
            >
              清空筛选
            </button>
          )}
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        {categories.map((category) => (
          <button
            key={category}
            type="button"
            disabled={!interactive}
            aria-pressed={active === category}
            onClick={() => update(query, category)}
            className={`rounded-full px-4 py-2 text-sm font-medium transition ${
              active === category
                ? "bg-brand text-white shadow-md shadow-brand/20"
                : "bg-white text-slate-600 ring-1 ring-line hover:bg-slate-50"
            }`}
          >
            {category}
          </button>
        ))}
      </div>

      <div
        className={
          filtered.length === 1
            ? "mt-6 grid"
            : "mt-6 grid gap-5 md:grid-cols-2 xl:grid-cols-3"
        }
      >
        {filtered.map((product, index) => (
          <Reveal key={product.id} delay={(index % 4) * 60}>
            <article
              className={
                "card-hover group flex h-full flex-col overflow-hidden " +
                (filtered.length === 1 ? "md:flex-row md:items-center" : "")
              }
            >
              <ProductCardImage
                category={product.category}
                alt={product.name}
                imageUrl={product.imageUrl}
                className={
                  filtered.length === 1
                    ? "h-52 shrink-0 md:h-80 md:w-1/3"
                    : "h-48"
                }
              />
              <div className="flex min-w-0 flex-1 flex-col p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="text-xs font-semibold text-brand">
                      {product.category}
                    </div>
                    <h2 className="mt-2 break-all font-mono text-xl font-bold text-slate-900">
                      {product.model}
                    </h2>
                    <div className="mt-1 text-sm text-slate-600">
                      {product.name}
                    </div>
                  </div>
                  {product.package && (
                    <span className="rounded-full bg-slate-100 px-3 py-1 text-xs text-slate-600">
                      {product.package}
                    </span>
                  )}
                </div>

                {product.highlight && (
                  <p className="mt-4 text-sm leading-7 text-muted">
                    {product.highlight}
                  </p>
                )}

                {product.specs && product.specs.length > 0 && (
                  <div className="mt-5 grid gap-2 sm:grid-cols-2">
                    {product.specs.map((spec) => (
                      <div
                        key={`${spec.label}-${spec.value}`}
                        className="flex flex-col rounded-xl bg-slate-50 px-3 py-2 text-sm"
                      >
                        <span className="text-muted">{spec.label}</span>
                        <span className="font-medium">{spec.value}</span>
                      </div>
                    ))}
                  </div>
                )}

                {product.features && product.features.length > 0 && (
                  <ul className="mt-5 flex flex-wrap gap-2">
                    {product.features.map((feature) => (
                      <li
                        key={feature}
                        className="rounded-full border border-line px-3 py-1 text-xs text-slate-600"
                      >
                        {feature}
                      </li>
                    ))}
                  </ul>
                )}

                <div className="mt-auto flex flex-wrap items-center justify-between gap-3 pt-6">
                  {loggedIn ? (
                    <a
                      href={`/api/docs/${product.id}`}
                      className="text-sm font-semibold text-brand hover:underline"
                    >
                      下载{product.hasDoc ? "规格书" : "参数表"} ↓
                    </a>
                  ) : (
                    <Link
                      href={"/login?from=" + encodeURIComponent(returnUrl)}
                      className="text-sm font-semibold text-brand hover:underline"
                    >
                      登录后下载{product.hasDoc ? "规格书" : "参数表"} ↓
                    </Link>
                  )}
                  <Link
                    href={
                      "/contact?product=" + encodeURIComponent(product.model)
                    }
                    className="rounded-lg bg-brand px-3 py-2 text-sm font-semibold text-white hover:bg-brand-dark"
                  >
                    询价该型号 →
                  </Link>
                </div>
              </div>
            </article>
          </Reveal>
        ))}
      </div>

      {filtered.length === 0 && (
        <div className="card mt-8 p-10 text-center text-muted">
          <p className="font-semibold text-slate-800">没有匹配的型号</p>
          <p className="mt-2 text-sm">
            可以减少关键词，或直接提交需求，请业务人员协助查找。
          </p>
          <Link
            className="mt-4 inline-flex text-sm font-semibold text-brand"
            href={"/contact?product=" + encodeURIComponent(query.trim())}
          >
            询问其他型号 →
          </Link>
        </div>
      )}

      <div className="mt-12">
        <SectionHeading
          title="更多可配套品类"
          subtitle="除以上展示型号外，公司还可提供电阻、电容、电感、二三极管、开关连接器、场效应管（MOS）及各类 IC 集成电路的选型与供货支持。"
        />
      </div>
    </section>
  );
}
