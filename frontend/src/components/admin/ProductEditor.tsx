"use client";
import { ImagePlus, Loader2, Plus, Trash2, X } from "lucide-react";
import { useRef, useState } from "react";
import { toast } from "sonner";
import { ProductVisual } from "@/components/store/ProductVisual";
import { ApiError, mediaUrl } from "@/lib/api";
import { CATEGORY_LABEL, cn } from "@/lib/format";
import type { Category, Color, Fit, GarmentType, Gender, Product } from "@/lib/types";
import { useAdminApi, viewAction } from "./adminApi";

const GARMENTS: GarmentType[] = ["tshirt", "shirt", "hoodie", "jacket", "dress", "skirt", "trousers", "shorts", "set", "accessory"];
const CAT_TO_GARMENT: Partial<Record<Category, GarmentType>> = {
  dresses: "dress", tops: "tshirt", shirts: "shirt", tshirts: "tshirt", hoodies: "hoodie", jackets: "jacket",
  trousers: "trousers", jeans: "trousers", skirts: "skirt", shorts: "shorts", sets: "set", shoes: "accessory", accessories: "accessory", wigs: "accessory", installations: "accessory",
};
const PRESETS = { Letters: ["XS", "S", "M", "L", "XL", "XXL"], Waist: ["28", "30", "32", "34", "36", "38"], "Shoes EU": ["36", "37", "38", "39", "40", "41", "42"], "One size": ["ONE SIZE"] };

interface Draft {
  name: string; description: string; price: string; compare_at_price: string;
  category: Category; gender: Gender; garment_type: GarmentType; fit: Fit;
  colors: Color[]; stock: { size: string; qty: string }[]; images: string[]; tags: string;
  is_active: boolean; is_featured: boolean; is_new: boolean;
}

const toDraft = (p?: Product | null): Draft => ({
  name: p?.name ?? "",
  description: p?.description ?? "",
  price: p ? String(p.price) : "",
  compare_at_price: p?.compare_at_price ? String(p.compare_at_price) : "",
  category: p?.category ?? "tshirts",
  gender: p?.gender ?? "unisex",
  garment_type: p?.garment_type ?? "tshirt",
  fit: p?.fit ?? "regular",
  colors: p?.colors?.length ? p.colors : [{ name: "Black", hex: "#111111" }],
  stock: p?.stock ? Object.entries(p.stock).map(([size, qty]) => ({ size, qty: String(qty) })) : PRESETS.Letters.slice(0, 5).map((s) => ({ size: s, qty: "10" })),
  images: p?.images ?? [],
  tags: p?.tags?.join(", ") ?? "",
  is_active: p?.is_active ?? true,
  is_featured: p?.is_featured ?? false,
  is_new: p?.is_new ?? true,
});

function Toggle({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button type="button" onClick={() => onChange(!on)} className="flex items-center gap-3 rounded-2xl bg-surface px-4 py-3 text-sm font-medium" aria-pressed={on}>
      <span className={cn("relative h-6 w-11 rounded-full transition", on ? "bg-ember" : "bg-ink/15")}>
        <span className={cn("absolute top-0.5 h-5 w-5 rounded-full bg-surface shadow transition-all", on ? "left-[22px]" : "left-0.5")} />
      </span>
      {label}
    </button>
  );
}

export function ProductEditor({ product, onSaved, onCancel }: { product: Product | null; onSaved: (p: Product) => void; onCancel: () => void }) {
  const call = useAdminApi();
  const [d, setD] = useState<Draft>(() => toDraft(product));
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(0);
  const [err, setErr] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);
  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setD((x) => ({ ...x, [k]: v }));

  const upload = async (files: FileList | null) => {
    if (!files) return;
    const list = Array.from(files).slice(0, 8 - d.images.length);
    for (const f of list) {
      if (!["image/jpeg", "image/png", "image/webp"].includes(f.type)) { toast.error(`${f.name}: use JPG, PNG or WebP`); continue; }
      if (f.size > 5 * 1024 * 1024) { toast.error(`${f.name} is over 5 MB`); continue; }
      setUploading((n) => n + 1);
      try {
        const fd = new FormData();
        fd.append("file", f);
        const r = await call<{ url: string }>("/api/admin/upload", { method: "POST", body: fd });
        setD((x) => ({ ...x, images: [...x.images, r.url].slice(0, 8) }));
      } catch (e) {
        toast.error(e instanceof ApiError ? e.message : "Upload failed");
      } finally {
        setUploading((n) => n - 1);
      }
    }
    if (fileRef.current) fileRef.current.value = "";
  };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr("");
    const price = Number(d.price);
    if (d.name.trim().length < 2) return setErr("Give the product a name");
    if (!(price > 0)) return setErr("Enter a valid price");
    const stock: Record<string, number> = {};
    for (const r of d.stock) {
      const s = r.size.trim().toUpperCase();
      if (!s) continue;
      if (!/^[A-Z0-9 ]{1,12}$/.test(s)) return setErr(`Size “${r.size}” can only use letters, numbers and spaces`);
      stock[s] = Math.max(0, Math.floor(Number(r.qty) || 0));
    }
    if (!Object.keys(stock).length) return setErr("Add at least one size");
    const body = {
      name: d.name.trim(), description: d.description.trim(), price,
      compare_at_price: d.compare_at_price ? Number(d.compare_at_price) : null,
      category: d.category, gender: d.gender, garment_type: d.garment_type, fit: d.fit,
      colors: d.colors.filter((c) => c.name.trim()).map((c) => ({ name: c.name.trim(), hex: c.hex.toLowerCase() })),
      stock, images: d.images, tags: d.tags.split(",").map((t) => t.trim()).filter(Boolean).slice(0, 15),
      is_active: d.is_active, is_featured: d.is_featured, is_new: d.is_new,
    };
    setBusy(true);
    try {
      const saved = product
        ? await call<Product>(`/api/admin/products/${product.id}`, { method: "PATCH", body: JSON.stringify({ ...body, compare_at_price: body.compare_at_price ?? 0 }) })
        : await call<Product>("/api/admin/products", { method: "POST", body: JSON.stringify(body) });
      toast.success(product ? "Product updated" : "Product published", saved.is_active ? { description: "Live on the store now", action: viewAction(`/product/${saved.slug}`) } : { description: "Hidden: switch on \"Visible in store\" to publish it" });
      onSaved(saved);
    } catch (e2) {
      setErr(e2 instanceof ApiError ? e2.message : "Save failed");
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={save} className="grid gap-6 md:grid-cols-[1fr_260px]">
      <div className="space-y-5">
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block sm:col-span-2">
            <span className="label">Product name</span>
            <input value={d.name} onChange={(e) => set("name", e.target.value)} maxLength={100} className="field" placeholder="e.g. Sunset Linen Wrap Dress" />
          </label>
          <label className="block sm:col-span-2">
            <span className="label">Description</span>
            <textarea value={d.description} onChange={(e) => set("description", e.target.value)} rows={3} maxLength={2000} className="field resize-none" />
          </label>
          <label className="block">
            <span className="label">Price (GH₵)</span>
            <input value={d.price} onChange={(e) => set("price", e.target.value.replace(/[^\d.]/g, ""))} inputMode="decimal" className="field" placeholder="250" />
          </label>
          <label className="block">
            <span className="label">Was price (optional)</span>
            <input value={d.compare_at_price} onChange={(e) => set("compare_at_price", e.target.value.replace(/[^\d.]/g, ""))} inputMode="decimal" className="field" placeholder="Shows a sale badge" />
          </label>
          <label className="block">
            <span className="label">Category</span>
            <select value={d.category} onChange={(e) => { const c = e.target.value as Category; setD((x) => ({ ...x, category: c, garment_type: CAT_TO_GARMENT[c] ?? x.garment_type })); }} className="field">
              {Object.entries(CATEGORY_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          </label>
          <label className="block">
            <span className="label">For</span>
            <select value={d.gender} onChange={(e) => set("gender", e.target.value as Gender)} className="field">
              <option value="women">Women</option><option value="men">Men</option><option value="unisex">Unisex</option>
            </select>
          </label>
          <label className="block">
            <span className="label">Fit preview shape</span>
            <select value={d.garment_type} onChange={(e) => set("garment_type", e.target.value as GarmentType)} className="field capitalize">
              {GARMENTS.map((g) => <option key={g} value={g}>{g}</option>)}
            </select>
          </label>
          <label className="block">
            <span className="label">Fit</span>
            <select value={d.fit} onChange={(e) => set("fit", e.target.value as Fit)} className="field">
              <option value="slim">Slim</option><option value="regular">Regular</option><option value="oversized">Oversized</option>
            </select>
          </label>
        </div>

        <div>
          <span className="label">Colours</span>
          <div className="space-y-2">
            {d.colors.map((c, i) => (
              <div key={i} className="flex items-center gap-2">
                <input type="color" value={c.hex} onChange={(e) => set("colors", d.colors.map((x, j) => (j === i ? { ...x, hex: e.target.value } : x)))} className="h-11 w-11 cursor-pointer rounded-xl border-0 bg-transparent" aria-label="Colour" />
                <input value={c.name} onChange={(e) => set("colors", d.colors.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))} maxLength={30} className="field" placeholder="Colour name" />
                <button type="button" onClick={() => set("colors", d.colors.filter((_, j) => j !== i))} className="grid h-11 w-11 shrink-0 place-items-center rounded-xl text-ink-300 hover:bg-rose-50 hover:text-rose-500" aria-label="Remove colour"><X className="h-4 w-4" /></button>
              </div>
            ))}
            {d.colors.length < 12 && <button type="button" onClick={() => set("colors", [...d.colors, { name: "", hex: "#ff5a1f" }])} className="pill h-9"><Plus className="h-4 w-4" /> Add colour</button>}
          </div>
        </div>

        <div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="label">Sizes & stock</span>
            <div className="flex gap-1.5">
              {Object.entries(PRESETS).map(([k, v]) => (
                <button key={k} type="button" onClick={() => set("stock", v.map((s) => ({ size: s, qty: d.stock.find((x) => x.size === s)?.qty ?? "10" })))} className="rounded-full bg-surface px-2.5 py-1 text-[11px] font-semibold">{k}</button>
              ))}
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {d.stock.map((r, i) => (
              <div key={i} className="flex items-center gap-1 rounded-2xl bg-surface p-1.5">
                <input value={r.size} onChange={(e) => set("stock", d.stock.map((x, j) => (j === i ? { ...x, size: e.target.value.toUpperCase().slice(0, 12) } : x)))} className="w-16 rounded-xl bg-bone px-2 py-2 text-center text-sm font-bold outline-none" aria-label="Size" />
                <input value={r.qty} onChange={(e) => set("stock", d.stock.map((x, j) => (j === i ? { ...x, qty: e.target.value.replace(/\D/g, "").slice(0, 6) } : x)))} inputMode="numeric" className={cn("w-full min-w-0 rounded-xl px-2 py-2 text-sm outline-none", Number(r.qty) <= 3 && "text-ember")} aria-label="Quantity" />
                <button type="button" onClick={() => set("stock", d.stock.filter((_, j) => j !== i))} className="px-1 text-ink-300 hover:text-rose-500" aria-label="Remove size"><X className="h-3.5 w-3.5" /></button>
              </div>
            ))}
            {d.stock.length < 20 && <button type="button" onClick={() => set("stock", [...d.stock, { size: "", qty: "0" }])} className="rounded-2xl border-2 border-dashed border-ink/10 text-sm font-semibold text-ink-500 hover:border-ember hover:text-ember">+ Size</button>}
          </div>
        </div>

        <label className="block">
          <span className="label">Tags (comma separated)</span>
          <input value={d.tags} onChange={(e) => set("tags", e.target.value)} maxLength={300} className="field" placeholder="linen, summer, bestseller" />
        </label>

        <div className="flex flex-wrap gap-2">
          <Toggle on={d.is_active} onChange={(v) => set("is_active", v)} label="Visible in store" />
          <Toggle on={d.is_featured} onChange={(v) => set("is_featured", v)} label="Trey’s pick" />
          <Toggle on={d.is_new} onChange={(v) => set("is_new", v)} label="New badge" />
        </div>
      </div>

      <div className="space-y-4">
        <div className="aspect-[4/5] overflow-hidden rounded-3xl bg-surface">
          <ProductVisual image={d.images[0]} type={d.garment_type} color={d.colors[0]?.hex ?? "#ddd"} fit={d.fit} alt="Preview" />
        </div>
        <div className="grid grid-cols-4 gap-2">
          {d.images.map((src, i) => (
            <div key={src} className="group relative aspect-square overflow-hidden rounded-xl bg-surface">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={mediaUrl(src)} alt="" className="h-full w-full object-cover" />
              <button type="button" onClick={() => set("images", d.images.filter((x) => x !== src))} className="absolute right-1 top-1 grid h-7 w-7 place-items-center rounded-full bg-black/65 text-white shadow transition active:scale-90 can-hover:inset-0 can-hover:h-auto can-hover:w-auto can-hover:rounded-none can-hover:bg-black/55 can-hover:opacity-0 can-hover:shadow-none can-hover:group-hover:opacity-100 can-hover:focus-visible:opacity-100" aria-label="Remove image"><Trash2 className="h-3.5 w-3.5 can-hover:h-4 can-hover:w-4" /></button>
              {i === 0 && <span className="absolute bottom-0.5 left-0.5 rounded bg-inverse px-1 text-[9px] font-bold text-inverse-fg">Cover</span>}
            </div>
          ))}
          {d.images.length < 8 && (
            <button type="button" onClick={() => fileRef.current?.click()} className="grid aspect-square place-items-center rounded-xl border-2 border-dashed border-ink/15 text-ink-500 hover:border-ember hover:text-ember" aria-label="Upload images">
              {uploading ? <Loader2 className="h-5 w-5 animate-spin" /> : <ImagePlus className="h-5 w-5" />}
            </button>
          )}
        </div>
        <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" multiple hidden onChange={(e) => upload(e.target.files)} />
        <p className="text-[11px] text-ink-500">No photo yet? The store shows a styled illustration in your chosen colour. Photos are optimised and stripped of location data automatically.</p>
        {err && <p className="rounded-xl bg-rose-50 px-3 py-2 text-sm text-rose-700">{err}</p>}
        <div className="grid grid-cols-2 gap-2">
          <button type="button" onClick={onCancel} className="btn-ghost">Cancel</button>
          <button disabled={busy || uploading > 0} className="btn-ember">{busy ? "Saving…" : product ? "Save" : "Publish"}</button>
        </div>
      </div>
    </form>
  );
}
