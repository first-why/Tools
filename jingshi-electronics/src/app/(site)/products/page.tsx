import type { Metadata } from "next";
import { PageBanner } from "@/components/PageBanner";
import { ProductsCatalog } from "@/components/ProductsCatalog";
import { siteImages } from "@/data/visuals";
import { getPublishedProducts } from "@/lib/catalog";
import { getSession } from "@/lib/auth";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "公司产品",
  description:
    "晶世电子产品中心：电源管理IC、LED驱动、保护开关IC、逻辑芯片及被动元件配套。",
};

export default async function ProductsPage() {
  const [products, session] = await Promise.all([
    getPublishedProducts(),
    getSession(),
  ]);

  return (
    <>
      <PageBanner
        eyebrow="PRODUCTS"
        title="公司产品"
        desc="按型号、分类或封装查找元器件。登录后可下载资料，也可以直接提交选型和报价需求。"
        variant={siteImages.productsBanner}
      />
      <ProductsCatalog products={products} loggedIn={Boolean(session)} />
    </>
  );
}
