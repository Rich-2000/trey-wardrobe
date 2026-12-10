import { clsx, type ClassValue } from "clsx";

export const cn = (...c: ClassValue[]) => clsx(c);

const ghs = new Intl.NumberFormat("en-GH", { style: "currency", currency: "GHS", minimumFractionDigits: 2 });
export const money = (n: number | null | undefined) => ghs.format(n ?? 0).replace("GHS", "GH₵").replace(/\s/, "");

/** Short money for tight spaces: GH₵950, GH₵12.4k, GH₵1.2M. */
export const moneyCompact = (n: number | null | undefined) => {
  const v = n ?? 0;
  if (Math.abs(v) < 10_000) return `GH₵${Math.round(v).toLocaleString("en-GH")}`;
  const [d, s] = Math.abs(v) >= 1_000_000 ? [1_000_000, "M"] : [1_000, "k"];
  return `GH₵${(v / d).toFixed(1).replace(/\.0$/, "")}${s}`;
};

export const dateTime = (iso?: string) =>
  iso ? new Date(iso).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "";

export const timeAgo = (iso?: string) => {
  if (!iso) return "";
  const s = Math.max(1, Math.round((Date.now() - new Date(iso).getTime()) / 1000));
  if (s < 60) return `${s}s ago`;
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  return `${Math.floor(s / 86400)}d ago`;
};

export const STATUS_META: Record<string, { label: string; tone: string; dot: string }> = {
  pending_payment: { label: "Pending payment", tone: "bg-amber-100 text-amber-800", dot: "bg-amber-500" },
  payment_confirmed: { label: "Paid", tone: "bg-emerald-100 text-emerald-800", dot: "bg-emerald-500" },
  processing: { label: "Processing", tone: "bg-sky-100 text-sky-800", dot: "bg-sky-500" },
  shipped: { label: "Shipped", tone: "bg-violet-100 text-violet-800", dot: "bg-violet-500" },
  delivered: { label: "Delivered", tone: "bg-ink/10 text-ink", dot: "bg-ink" },
  cancelled: { label: "Cancelled", tone: "bg-rose-100 text-rose-700", dot: "bg-rose-500" },
};

export const CATEGORY_LABEL: Record<string, string> = {
  dresses: "Dresses", wigs: "Wigs", installations: "Wig installation", tops: "Tops", shirts: "Shirts", tshirts: "T-shirts", hoodies: "Hoodies", jackets: "Jackets",
  trousers: "Trousers", jeans: "Jeans", skirts: "Skirts", shorts: "Shorts", sets: "Co-ord sets", shoes: "Shoes & sandals", accessories: "Accessories",
};

/** Hair products: wigs are sold by length, installations are a single booking. */
export const isHair = (category?: string) => category === "wigs" || category === "installations";

/** How a size label reads to customers: inches for wigs, "Standard" for installs, as-is for clothing. */
export function sizeLabel(category: string | undefined, size: string) {
  if (category === "wigs" && /^\d+$/.test(size)) return `${size}″`;
  if (size === "STANDARD") return "Standard";
  return size;
}

export const uid = () =>
  typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
