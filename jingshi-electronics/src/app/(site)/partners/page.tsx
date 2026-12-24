import type { Metadata } from "next";
import { PageBanner } from "@/components/PageBanner";
import { PartnersGrid } from "@/components/PartnersGrid";
import { siteImages } from "@/data/visuals";
import { getPublishedPartners } from "@/lib/catalog";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "合作伙伴",
  description: "晶世电子合作品牌矩阵，由后台实时维护。",
};

export default async function PartnersPage() {
  const partners = await getPublishedPartners();

  return (
    <>
      <PageBanner
        eyebrow="PARTNERS"
        title="合作伙伴"
        desc="与国内外知名元器件品牌保持合作，为客户提供稳定货源与专业选型支持。"
        variant={siteImages.chip}
      />
      <PartnersGrid partners={partners} />
    </>
  );
}
