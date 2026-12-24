import { prisma } from "@/lib/prisma";
import { parseJsonArray, parseSpecs } from "@/lib/utils";

export async function getPublishedProducts() {
  const products = await prisma.product.findMany({
    where: { published: true },
    orderBy: [{ sortOrder: "asc" }, { updatedAt: "desc" }],
  });

  return products.map((p) => ({
    id: p.id,
    name: p.name,
    model: p.model,
    category: p.category,
    package: p.packageType || undefined,
    highlight: p.highlight || undefined,
    description: p.description || undefined,
    imageUrl: p.imageUrl || undefined,
    hasDoc: Boolean(p.docFile),
    specs: parseSpecs(p.specsJson),
    features: parseJsonArray(p.featuresJson),
  }));
}

export async function getPublishedPartners() {
  return prisma.partner.findMany({
    where: { published: true },
    orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
  });
}

export { productLines } from "@/data/visuals";
