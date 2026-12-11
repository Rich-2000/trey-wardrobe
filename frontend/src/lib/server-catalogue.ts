import "server-only";
import { FALLBACK_PRODUCTS } from "./fallback";
import type { Product } from "./types";

const API = (process.env.API_INTERNAL_URL || process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000").replace(/\/$/, "");
export const API_ORIGIN = API;

/** Server-side product lookup for previews and SEO. Falls back to the bundled catalogue. */
export async function fetchProductServer(slug: string): Promise<Product | null> {
  if (!/^[a-z0-9-]{1,90}$/.test(slug)) return null;
  try {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 3000);
    const res = await fetch(`${API}/api/products/${slug}`, { signal: ctrl.signal, next: { revalidate: 60 } });
    clearTimeout(t);
    if (res.status === 404) return FALLBACK_PRODUCTS.find((p) => p.slug === slug) ?? null;
    if (res.ok) return (await res.json()).product as Product;
  } catch {}
  return FALLBACK_PRODUCTS.find((p) => p.slug === slug) ?? null;
}

export async function fetchAllSlugs(): Promise<{ slug: string; updated?: string }[]> {
  try {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 4000);
    const res = await fetch(`${API}/api/products?limit=60&page=1`, { signal: ctrl.signal, next: { revalidate: 300 } });
    clearTimeout(t);
    if (res.ok) {
      const first = await res.json();
      const items: Product[] = [...first.items];
      for (let page = 2; page <= Math.min(first.pages, 20); page++) {
        const r = await fetch(`${API}/api/products?limit=60&page=${page}`, { next: { revalidate: 300 } });
        if (r.ok) items.push(...(await r.json()).items);
      }
      return items.map((p) => ({ slug: p.slug, updated: p.created_at }));
    }
  } catch {}
  return FALLBACK_PRODUCTS.map((p) => ({ slug: p.slug }));
}

/** Absolute JPEG URL (or local file path) for a product image, suitable for social previews. */
export function shareImage(src?: string | null): { file?: string; url?: string } | null {
  if (!src) return null;
  if (src.startsWith("/products/")) return { file: src.replace("/products/", "/products/jpg/").replace(/\.webp$/, ".jpg") };
  if (src.startsWith("/api/media/")) return { url: `${API}${src}?format=jpg` };
  if (src.includes("images.unsplash.com")) return { url: src.replace(/([?&])w=\d+/, "$1w=900") + "&fm=jpg" };
  return { url: src };
}
