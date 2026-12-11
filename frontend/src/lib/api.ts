import type { Order, Paged, PaymentInstructions, Product, StoreSettings } from "./types";
import { FALLBACK_PRODUCTS, FALLBACK_SETTINGS, filterFallback } from "./fallback";

export const API_URL = (process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000").replace(/\/$/, "");
export const WS_URL = API_URL.replace(/^http/, "ws");

export class ApiError extends Error {
  constructor(public status: number, message: string, public errors?: { field: string; message: string }[]) {
    super(message);
  }
}

type Opts = RequestInit & { token?: string | null; timeout?: number };

export async function api<T>(path: string, { token, timeout = 12000, headers, ...init }: Opts = {}): Promise<T> {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeout);
  try {
    const res = await fetch(`${API_URL}${path}`, {
      ...init,
      signal: init.signal ?? ctrl.signal,
      headers: {
        ...(init.body && !(init.body instanceof FormData) ? { "Content-Type": "application/json" } : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...headers,
      },
    });
    if (!res.ok) {
      let detail = res.statusText || "Request failed";
      let errors;
      try {
        const body = await res.json();
        detail = typeof body.detail === "string" ? body.detail : detail;
        errors = body.errors;
      } catch {}
      if (res.status === 429) detail = "You're going a little fast; please wait a moment and try again.";
      throw new ApiError(res.status, detail, errors);
    }
    if (res.status === 204) return undefined as T;
    const ct = res.headers.get("content-type") || "";
    return (ct.includes("json") ? res.json() : res.text()) as Promise<T>;
  } catch (e) {
    if (e instanceof ApiError) throw e;
    throw new ApiError(0, "We couldn't reach the store. Check your connection and try again.");
  } finally {
    clearTimeout(t);
  }
}

export const mediaUrl = (src?: string | null) => (!src ? "" : src.startsWith("/api/") ? `${API_URL}${src}` : src);

/** Responsive image URL: resizes Unsplash/CDN images on the fly, passes uploads through. */
export function imgSrc(src: string | null | undefined, w: number) {
  const u = mediaUrl(src);
  if (!u.includes("images.unsplash.com")) return u;
  return u.replace(/([?&])w=\d+/, `$1w=${w}`).replace(/([?&])q=\d+/, "$1q=72");
}
export const imgSrcSet = (src: string | null | undefined) =>
  src && src.includes("images.unsplash.com") ? [360, 540, 800, 1100].map((w) => `${imgSrc(src, w)} ${w}w`).join(", ") : undefined;

/** Live price/stock for items in the bag (by slug). Returns null when offline. */
export async function getLiveProducts(slugs: string[]): Promise<Product[] | null> {
  if (!slugs.length) return [];
  try {
    const r = await api<{ items: Product[] }>(`/api/products/batch/by-slug?slugs=${encodeURIComponent(slugs.join(","))}`, { timeout: 6000 });
    return r.items;
  } catch {
    return null;
  }
}

export interface ProductQuery {
  category?: string; gender?: string; q?: string; sort?: string; featured?: boolean; sale?: boolean;
  min_price?: number; max_price?: number; page?: number; limit?: number;
}

function qs(params: Record<string, unknown>) {
  const s = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== null && v !== "") s.set(k, String(v));
  });
  const str = s.toString();
  return str ? `?${str}` : "";
}

/** Catalogue calls transparently fall back to the bundled offline catalogue. */
export async function getProducts(q: ProductQuery = {}): Promise<Paged<Product> & { offline?: boolean }> {
  try {
    return await api<Paged<Product>>(`/api/products${qs(q as Record<string, unknown>)}`, { timeout: 8000 });
  } catch (e) {
    if (e instanceof ApiError && e.status !== 0 && e.status < 500) throw e;
    return { ...filterFallback(q), offline: true };
  }
}

export async function getProduct(slug: string): Promise<{ product: Product; related: Product[]; offline?: boolean } | null> {
  try {
    return await api(`/api/products/${encodeURIComponent(slug)}`, { timeout: 8000 });
  } catch (e) {
    if (e instanceof ApiError && e.status === 404) return null;
    const product = FALLBACK_PRODUCTS.find((p) => p.slug === slug);
    if (!product) return null;
    return { product, related: FALLBACK_PRODUCTS.filter((p) => p.category === product.category && p.slug !== slug).slice(0, 4), offline: true };
  }
}

export async function getSettings(): Promise<StoreSettings> {
  try {
    return await api<StoreSettings>("/api/settings", { timeout: 6000, cache: "no-store" });
  } catch {
    return FALLBACK_SETTINGS;
  }
}

export type OrderResponse = { order: Order; payment: PaymentInstructions; live_token?: string };