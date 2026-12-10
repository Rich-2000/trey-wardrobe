"use client";
import Link from "next/link";
import { X } from "lucide-react";
import { useEffect, useState } from "react";
import { getLiveProducts } from "@/lib/api";
import { FALLBACK_PRODUCTS } from "@/lib/fallback";
import { cn, money } from "@/lib/format";
import { useRecent } from "@/lib/store";
import type { Product } from "@/lib/types";
import { ProductVisual } from "./ProductVisual";

/** Horizontal strip of pieces the shopper looked at recently (stored on this device). */
export function RecentlyViewed({ className, exclude }: { className?: string; exclude?: string }) {
  const slugs = useRecent((s) => s.slugs);
  const [items, setItems] = useState<Product[]>([]);
  const wanted = slugs.filter((s) => s !== exclude).slice(0, 10);
  const key = wanted.join(",");

  useEffect(() => {
    if (!key) { setItems([]); return; }
    let alive = true;
    const list = key.split(",");
    getLiveProducts(list).then((live) => {
      if (!alive) return;
      const pool = live ?? FALLBACK_PRODUCTS;
      setItems(list.map((s) => pool.find((p) => p.slug === s)).filter(Boolean) as Product[]);
    });
    return () => { alive = false; };
  }, [key]);

  if (!items.length) return null;
  return (
    <section className={className}>
      <div className="flex items-center justify-between">
        <h2 className="font-display text-2xl font-bold tracking-tight">Recently viewed</h2>
        <button onClick={() => useRecent.setState({ slugs: [] })} className="flex items-center gap-1 text-xs font-semibold text-fg-muted hover:text-fg">
          <X className="h-3.5 w-3.5" /> Clear
        </button>
      </div>
      <div className="mp-strip bleed-x mt-4 flex snap-x gap-3 overflow-x-auto pb-2">
        {items.map((p) => (
          <Link key={p.slug} href={`/product/${p.slug}`} className={cn("group w-36 shrink-0 snap-start sm:w-44")}>
            <div className="aspect-[3/4] overflow-hidden rounded-2xl border border-line">
              <div className="h-full w-full transition-transform duration-700 ease-sv group-hover:scale-105">
                <ProductVisual image={p.images[0]} type={p.garment_type} color={p.colors[0]?.hex ?? "#ddd"} alt={p.name} sizes="180px" />
              </div>
            </div>
            <p className="mt-2 line-clamp-1 text-sm font-medium group-hover:text-ember">{p.name}</p>
            <p className="text-sm font-bold">{money(p.price)}</p>
          </Link>
        ))}
      </div>
    </section>
  );
}
