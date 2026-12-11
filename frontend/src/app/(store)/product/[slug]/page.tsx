import type { Metadata } from "next";
import { ProductView } from "@/components/store/ProductView";
import { CATEGORY_LABEL } from "@/lib/format";
import { fetchProductServer } from "@/lib/server-catalogue";
import { productUrl, shareImageUrl, SITE_NAME } from "@/lib/site";

type Props = { params: Promise<{ slug: string }> };

const ghs = (n: number) => `GH₵${n.toLocaleString("en-GH", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

/** Trim to a whole word so previews never end mid-word ("…pay by mobile money or ban."). */
const clip = (t: string, n: number) => (t.length <= n ? t : `${t.slice(0, n).replace(/\s+\S*$/, "")}…`);

/**
 * Server-rendered link-preview tags, set up the way Facebook, Instagram and Shopify stores do it:
 * a big 1200×630 photo on top, then the product name and price, then the site name.
 * No description in the preview tags, so chat apps show a clean card instead of a paragraph.
 */
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const p = await fetchProductServer(slug);
  if (!p) return { title: "Product not found", robots: { index: false } };
  const title = `${p.name} · ${ghs(p.price)}`;
  // what chat apps show under the photo; the browser tab keeps the shorter title (layout adds the shop name)
  const cardTitle = `${title} at ${SITE_NAME}`;
  const url = productUrl(p.slug);
  const image = { url: shareImageUrl(p.slug, p.images[0]), width: 1200, height: 630, type: "image/jpeg", alt: p.name };
  return {
    title,
    // null (not omitted) so the shop-wide description isn't inherited into the preview card either
    description: null,
    alternates: { canonical: url },
    openGraph: { type: "website", url, siteName: SITE_NAME, title: cardTitle, locale: "en_GH", images: [image] },
    twitter: { card: "summary_large_image", title: cardTitle, images: [image] },
    other: {
      // set here rather than as `description`, because Next.js copies `description` into the
      // og:/twitter: tags and chat apps would print it under the photo. Google still reads it.
      description: clip(`${p.description} Sizes ${p.sizes.join(", ")}. Pay by mobile money or bank transfer.`, 160),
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
    image: shareImageUrl(p.slug, p.images[0]),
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
