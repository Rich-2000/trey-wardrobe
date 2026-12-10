"use client";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowRight, Heart, ShoppingBag, X } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { ProductVisual } from "@/components/store/ProductVisual";
import { openQuickView } from "@/components/store/QuickView";
import { getLiveProducts } from "@/lib/api";
import { FALLBACK_PRODUCTS } from "@/lib/fallback";
import { cn, money } from "@/lib/format";
import { useWishlist } from "@/lib/store";
import type { Product } from "@/lib/types";

export default function WishlistPage() {
  const items = useWishlist((s) => s.items);
  const remove = useWishlist((s) => s.remove);
  const [mounted, setMounted] = useState(false);
  const [live, setLive] = useState<Record<string, Product>>({});
  useEffect(() => setMounted(true), []);
  const key = items.map((i) => i.slug).join(",");
  useEffect(() => {
    if (!key) return;
    getLiveProducts(key.split(",")).then((r) => {
      const pool = r ?? FALLBACK_PRODUCTS;
      setLive(Object.fromEntries(pool.map((p) => [p.slug, p])));
    });
  }, [key]);

  if (!mounted) return <div className="container pt-10"><div className="skeleton h-80" /></div>;

  return (
    <div className="container pt-6">
      <div className="flex items-end justify-between gap-3">
        <div>
          <p className="text-sm text-fg-muted">{items.length} saved</p>
          <h1 className="font-display text-4xl font-bold tracking-tight md:text-5xl">Saved items</h1>
        </div>
      </div>
      {items.length === 0 ? (
        <div className="mt-10 rounded-[2rem] border border-line bg-surface p-12 text-center shadow-card">
          <Heart className="mx-auto h-10 w-10 text-fg-subtle" />
          <p className="mt-4 font-display text-2xl font-bold">Nothing saved yet</p>
          <p className="mt-1 text-fg-muted">Tap the heart on any piece to keep it here.</p>
          <Link href="/shop" className="btn-ember mt-6">Browse the collection <ArrowRight className="h-4 w-4" /></Link>
        </div>
      ) : (
        <motion.ul layout className="mt-8 grid grid-cols-2 gap-x-4 gap-y-8 md:grid-cols-3 lg:grid-cols-4">
          <AnimatePresence>
            {items.map((i) => {
              const p = live[i.slug];
              const gone = Object.keys(live).length > 0 && !p;
              const priceDrop = p && p.price < i.price;
              return (
                <motion.li key={i.slug} layout initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.9 }} className="group">
                  <div className="relative overflow-hidden rounded-[1.5rem] border border-line bg-surface shadow-card">
                    <Link href={`/product/${i.slug}`} className="block aspect-[3/4]">
                      <div className="h-full w-full transition-transform duration-[1200ms] ease-sv group-hover:scale-105">
                        <ProductVisual image={p?.images[0] ?? i.image} type={i.garmentType} color={i.colorHex ?? "#ddd"} alt={i.name} />
                      </div>
                    </Link>
                    <button onClick={() => { remove(i.slug); toast("Removed from saved items", { description: i.name }); }} className="glass absolute right-3 top-3 grid h-9 w-9 place-items-center rounded-full" aria-label={`Remove ${i.name}`}><X className="h-4 w-4" /></button>
                    {priceDrop && <span className="absolute left-3 top-3 rounded-full bg-emerald-500 px-2.5 py-1 text-[10px] font-bold text-white">Price dropped</span>}
                    {gone && <span className="absolute inset-x-3 bottom-3 rounded-full bg-inverse py-2 text-center text-xs font-semibold text-inverse-fg">No longer available</span>}
                    {p && !gone && (
                      <button onClick={() => openQuickView(p)} className="glass absolute inset-x-3 bottom-3 flex h-10 items-center justify-center gap-1.5 rounded-full text-[13px] font-semibold transition hover:!bg-inverse hover:!text-inverse-fg">
                        <ShoppingBag className="h-4 w-4" /> Add to bag
                      </button>
                    )}
                  </div>
                  <p className="mt-3 line-clamp-1 px-1 text-sm font-semibold">{i.name}</p>
                  <p className={cn("px-1 text-sm font-bold", priceDrop && "text-emerald-600")}>{money(p?.price ?? i.price)} {priceDrop && <span className="text-xs font-normal text-fg-subtle line-through">{money(i.price)}</span>}</p>
                </motion.li>
              );
            })}
          </AnimatePresence>
        </motion.ul>
      )}
    </div>
  );
}
