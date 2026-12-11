import raw from "./fallback-catalogue.json";
import type { Paged, Product, StoreSettings } from "./types";
import type { ProductQuery } from "./api";

/**
 * Bundled offline catalogue. Used whenever the API can't be reached, so the store
 * never shows an empty page. The same items are seeded into MongoDB (flagged
 * `is_fallback`) and Trey can delete them from the admin dashboard.
 */
type Raw = (typeof raw)[number];

export const FALLBACK_PRODUCTS: Product[] = (raw as Raw[]).filter((p) => (p as { is_active?: boolean }).is_active !== false).map((p, i) => ({
  id: `offline-${String(i).padStart(4, "0")}`,
  name: p.name,
  slug: p.slug,
  description: p.description,
  price: p.price,
  compare_at_price: p.compare_at_price ?? null,
  category: p.category as Product["category"],
  gender: p.gender as Product["gender"],
  garment_type: p.garment_type as Product["garment_type"],
  fit: p.fit as Product["fit"],
  colors: p.colors,
  sizes: Object.keys(p.stock),
  in_stock: Object.fromEntries(Object.entries(p.stock).map(([k, v]) => [k, (v as number) > 0])),
  low_stock: Object.fromEntries(Object.entries(p.stock).map(([k, v]) => [k, (v as number) <= 3])),
  images: (p as { images?: string[] }).images ?? [],
  tags: p.tags,
  is_featured: p.is_featured,
  is_new: p.is_new,
  is_fallback: true,
  total_stock: Object.values(p.stock).reduce((a, b) => a + (b as number), 0),
  created_at: new Date(Date.UTC(2026, 11, 1) - i * 3600_000).toISOString(),
}));

export const FALLBACK_SETTINGS: StoreSettings = {
  store_name: "Trey Wardrobe",
  momo_number: "0240000000",
  momo_name: "Trey Wardrobe",
  momo_network: "MTN",
  whatsapp: "",
  delivery_fee: 30,
  free_delivery_threshold: 1000,
  pickup_address: "Accra, Ghana",
  // never show a built-in message: the announcement only ever comes from the admin settings
  announcement: "",
  instagram: "",
  payment_options: {
    methods: ["momo"],
    momo: {
      networks: [{ id: "MTN", label: "MTN MoMo" }, { id: "Telecel", label: "Telecel Cash" }, { id: "AirtelTigo", label: "AT Money" }],
      accounts: [{ network: "MTN", label: "MTN MoMo" }],
    },
    bank: null,
  },
};

export function filterFallback(q: ProductQuery): Paged<Product> {
  let list = [...FALLBACK_PRODUCTS];
  if (q.category) list = list.filter((p) => p.category === q.category);
  if (q.gender) list = list.filter((p) => (q.gender === "unisex" ? p.gender === "unisex" : [q.gender, "unisex"].includes(p.gender)));
  if (q.featured !== undefined) list = list.filter((p) => p.is_featured === q.featured);
  if (q.sale) list = list.filter((p) => !!p.compare_at_price);
  if (q.q) {
    const t = q.q.toLowerCase();
    list = list.filter((p) => p.name.toLowerCase().includes(t) || p.tags.some((x) => x.includes(t)) || p.category.includes(t));
  }
  if (q.min_price !== undefined) list = list.filter((p) => p.price >= q.min_price!);
  if (q.max_price !== undefined) list = list.filter((p) => p.price <= q.max_price!);
  if (q.sort === "price_asc") list.sort((a, b) => a.price - b.price);
  if (q.sort === "price_desc") list.sort((a, b) => b.price - a.price);
  if (q.sort === "name") list.sort((a, b) => a.name.localeCompare(b.name));
  const limit = q.limit ?? 24;
  const page = q.page ?? 1;
  return { items: list.slice((page - 1) * limit, page * limit), total: list.length, page, pages: Math.max(1, Math.ceil(list.length / limit)) };
}