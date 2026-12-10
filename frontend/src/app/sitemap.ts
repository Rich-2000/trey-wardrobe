import type { MetadataRoute } from "next";
import { CATEGORY_LABEL } from "@/lib/format";
import { fetchAllSlugs } from "@/lib/server-catalogue";
import { SITE_URL } from "@/lib/site";

export const revalidate = 300;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const products = await fetchAllSlugs();
  const now = new Date();
  return [
    { url: SITE_URL, lastModified: now, changeFrequency: "daily", priority: 1 },
    { url: `${SITE_URL}/shop`, lastModified: now, changeFrequency: "daily", priority: 0.9 },
    ...["women", "men", "unisex"].map((g) => ({ url: `${SITE_URL}/shop?gender=${g}`, lastModified: now, priority: 0.8 })),
    ...Object.keys(CATEGORY_LABEL).map((c) => ({ url: `${SITE_URL}/shop?category=${c}`, lastModified: now, priority: 0.7 })),
    ...products.map((p) => ({ url: `${SITE_URL}/product/${p.slug}`, lastModified: p.updated ? new Date(p.updated) : now, changeFrequency: "weekly" as const, priority: 0.8 })),
    { url: `${SITE_URL}/fit-finder`, lastModified: now, priority: 0.5 },
    { url: `${SITE_URL}/about`, lastModified: now, priority: 0.4 },
  ];
}
