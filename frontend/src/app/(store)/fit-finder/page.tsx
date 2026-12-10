"use client";
import Link from "next/link";
import { Ruler, ShoppingBag } from "lucide-react";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import type { Look } from "@/components/store/AvatarFigure";
import { ProductVisual } from "@/components/store/ProductVisual";
import { TryOnStudio } from "@/components/store/TryOnStudio";
import { recommendSize } from "@/lib/fit";
import { cn, money } from "@/lib/format";
import { useProducts } from "@/lib/hooks";
import { outfitGender } from "@/lib/avatarFrame";
import { useAvatar, useCart } from "@/lib/store";
import type { Product } from "@/lib/types";

const TOPS = ["tshirt", "shirt", "hoodie", "jacket"];
const BOTTOMS = ["trousers", "shorts", "skirt"];
const FULL = ["dress", "set"];

export default function FitFinderPage() {
  const { data, loading } = useProducts({ limit: 60 });
  const avatar = useAvatar((s) => s.avatar);
  const add = useCart((s) => s.add);
  const [top, setTop] = useState<Product | null>(null);
  const [bottom, setBottom] = useState<Product | null>(null);
  const [full, setFull] = useState<Product | null>(null);
  const [tab, setTab] = useState<"top" | "bottom" | "full">("full");

  const items = data?.items ?? [];
  const list = items.filter((p) => (tab === "top" ? TOPS : tab === "bottom" ? BOTTOMS : FULL).includes(p.garment_type));
  const sizeFor = (p: Product) => recommendSize(avatar, p.sizes.filter((s) => p.in_stock[s]), p.garment_type, p.fit);

  const outfit = full ? [full] : [bottom, top].filter(Boolean) as Product[];
  const looks: Look[] = useMemo(
    () => outfit.map((p) => ({ type: p.garment_type, color: p.colors[0]?.hex ?? "#888", size: sizeFor(p), fit: p.fit })),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [full, top, bottom, avatar]
  );

  const pick = (p: Product) => {
    if (FULL.includes(p.garment_type)) { setFull(full?.id === p.id ? null : p); setTop(null); setBottom(null); }
    else if (TOPS.includes(p.garment_type)) { setTop(top?.id === p.id ? null : p); setFull(null); }
    else { setBottom(bottom?.id === p.id ? null : p); setFull(null); }
  };

  return (
    <div className="container pt-6">
      <div className="max-w-2xl">
        <span className="inline-flex items-center gap-2 rounded-full bg-ember-50 px-3 py-1 text-xs font-semibold text-ember-700">
          <Ruler className="h-3.5 w-3.5" /> Fit finder
        </span>
        <h1 className="mt-4 font-display text-4xl font-bold tracking-tight md:text-5xl">Find your size before you buy</h1>
        <p className="mt-3 text-fg-muted">Enter your measurements once. Every piece shows how it fits your shape and which size to order; you can also preview full outfits.</p>
      </div>

      <div className="mt-8">
        <TryOnStudio looks={looks} gender={outfitGender(full ? [full] : [top, bottom])} />
      </div>

      <section className="mt-10 rounded-[2rem] bg-surface p-4 md:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-2">
            {(["full", "top", "bottom"] as const).map((t) => (
              <button key={t} onClick={() => setTab(t)} className={cn("pill", tab === t && "pill-active")}>
                {t === "full" ? "Dresses & sets" : t === "top" ? "Tops" : "Bottoms"}
              </button>
            ))}
          </div>
          {outfit.length > 0 && (
            <button
              onClick={() => {
                outfit.forEach((p) => add(p, sizeFor(p) ?? p.sizes[0], p.colors[0]?.name ?? null, 1));
                toast.success("Outfit added to your bag in your sizes", { action: { label: "View bag", onClick: () => useCart.getState().setOpen(true) } });
              }}
              className="btn-ember h-11"
            >
              <ShoppingBag className="h-4 w-4" /> Add outfit · {money(outfit.reduce((a, p) => a + p.price, 0))}
            </button>
          )}
        </div>
        <div className="no-scrollbar mt-5 flex gap-3 overflow-x-auto pb-2">
          {loading && Array.from({ length: 6 }).map((_, i) => <div key={i} className="skeleton h-56 w-40 shrink-0" />)}
          {list.map((p) => {
            const on = [top, bottom, full].some((x) => x?.id === p.id);
            return (
              <button key={p.id} onClick={() => pick(p)} className={cn("w-40 shrink-0 overflow-hidden rounded-3xl border-2 bg-bone text-left transition", on ? "border-ember shadow-ember" : "border-transparent hover:border-ink/10")}>
                <div className="aspect-[4/5]">
                  <ProductVisual image={p.images[0]} type={p.garment_type} color={p.colors[0]?.hex ?? "#ddd"} fit={p.fit} alt={p.name} />
                </div>
                <div className="p-3">
                  <p className="line-clamp-1 text-sm font-semibold">{p.name}</p>
                  <p className="text-xs text-ink-500">
                    {money(p.price)} · fits {sizeFor(p) ?? "-"}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
        {outfit.length > 0 && (
          <p className="mt-3 text-sm text-ink-500">
            Wearing:{" "}
            {outfit.map((p, i) => (
              <span key={p.id}>
                {i > 0 && " + "}
                <Link href={`/product/${p.slug}`} className="font-semibold text-ink underline-offset-2 hover:underline">
                  {p.name}
                </Link>
              </span>
            ))}
          </p>
        )}
      </section>
    </div>
  );
}
