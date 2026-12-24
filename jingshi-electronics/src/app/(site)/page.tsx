import { HomeHero } from "@/components/HomeHero";
import { HomeSections } from "@/components/HomeSections";
import { ServiceShowcase } from "@/components/ServiceShowcase";
import { getPublishedPartners, getPublishedProducts } from "@/lib/catalog";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const [products, partners] = await Promise.all([
    getPublishedProducts(),
    getPublishedPartners(),
  ]);

  return (
    <>
      <HomeHero models={products.slice(0, 3).map((item) => item.model)} />
      <ServiceShowcase />
      <HomeSections products={products} partners={partners} />
    </>
  );
}
