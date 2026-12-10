import type { Metadata } from "next";
import { ProductView } from "@/components/store/ProductView";
import { CATEGORY_LABEL } from "@/lib/format";
import { fetchProductServer } from "@/lib/server-catalogue";
import { productUrl, SITE_NAME, SITE_URL } from "@/lib/site";

type Props = { params: Promise<{ slug: string }> };

const ghs = (n: number) => `GH₵${n.toLocaleString("en-GH", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

/** Server-rendered tags so every product link unfurls with photo, name and price on WhatsApp, Facebook, X, Instagram, Telegram, Slack… */
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const p = await fetchProductServer(slug);
  if (!p) return { title: "Product not found", robots: { index: false } };
  const title = `${p.name} · ${ghs(p.price)}`;
  const description = `${p.description} ${CATEGORY_LABEL[p.category] ?? ""} for ${p.gender}. Sizes ${p.sizes.join(", ")}. Order online and pay by mobile money or bank transfer.`.slice(0, 200);
  const url = productUrl(p.slug);
  return {
    title,
    description,
    alternates: { canonical: url },
    openGraph: { type: "website", url, siteName: SITE_NAME, title, description, locale: "en_GH" },
    twitter: { card: "summary_large_image", title, description },
    other: {
      "product:price:amount": p.price.toFixed(2),
      "product:price:currency": "GHS",
      "product:availability": p.sizes.some((s) => p.in_stock[s]) ? "in stock" : "out of stock",
      "product:brand": SITE_NAME,
    },
  };
}

export default async function ProductPage({ params }: Props) {
  const { slug } = await params;
  const p = await fetchProductServer(slug);
  const jsonLd = p && {
    "@context": "https://schema.org",
    "@type": "Product",
    name: p.name,
    description: p.description,
    sku: p.slug,
    brand: { "@type": "Brand", name: SITE_NAME },
    image: `${SITE_URL}/product/${p.slug}/opengraph-image`,
    category: CATEGORY_LABEL[p.category],
    offers: {
      "@type": "Offer",
      url: productUrl(p.slug),
      priceCurrency: "GHS",
      price: p.price.toFixed(2),
      availability: p.sizes.some((s) => p.in_stock[s]) ? "https://schema.org/InStock" : "https://schema.org/OutOfStock",
      itemCondition: "https://schema.org/NewCondition",
    },
  };
  return (
    <>
      {jsonLd && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />}
      <ProductView slug={slug} />
    </>
  );
}
