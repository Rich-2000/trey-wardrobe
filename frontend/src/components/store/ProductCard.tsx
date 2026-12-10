"use client";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import { Check, Eye, Heart, Plus } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { flyToCart } from "@/components/ui/motion";
import { CATEGORY_LABEL, cn, money } from "@/lib/format";
import { useCart, useWishlist } from "@/lib/store";
import type { Product } from "@/lib/types";
import { ProductVisual } from "./ProductVisual";
import { openQuickView } from "./QuickView";

export function WishButton({ p, className, size = "md" }: { p: Product; className?: string; size?: "md" | "lg" }) {
  const toggle = useWishlist((s) => s.toggle);
  const saved = useWishlist((s) => s.items.some((i) => i.slug === p.slug));
  const [mounted, setMounted] = useState(false);
  const [burst, setBurst] = useState(0);
  useEffect(() => setMounted(true), []);
  const on = mounted && saved;
  return (
    <button
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        const added = toggle(p);
        if (added) setBurst((b) => b + 1);
        toast(added ? "Saved to your wishlist" : "Removed from your wishlist", { description: p.name, duration: 2200 });
      }}
      aria-pressed={on}
      aria-label={on ? `Remove ${p.name} from saved items` : `Save ${p.name}`}
      className={cn("glass grid place-items-center rounded-full transition active:scale-90", size === "lg" ? "h-12 w-12" : "h-9 w-9", className)}
    >
      <motion.span key={burst} initial={burst ? { scale: 0.6 } : false} animate={{ scale: [0.6, 1.25, 1] }} transition={{ duration: 0.35 }}>
        <Heart className={cn(size === "lg" ? "h-5 w-5" : "h-4 w-4", "transition-colors", on ? "fill-ember text-ember" : "text-fg")} />
      </motion.span>
      <AnimatePresence>
        {burst > 0 && on && (
          <motion.span key={`r${burst}`} initial={{ scale: 0.4, opacity: 0.7 }} animate={{ scale: 1.9, opacity: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.5 }} className="pointer-events-none absolute inset-0 rounded-full border-2 border-ember" />
        )}
      </AnimatePresence>
    </button>
  );
}

export function ProductCard({ p, index = 0 }: { p: Product; index?: number }) {
  const add = useCart((s) => s.add);
  const [color, setColor] = useState(p.colors[0]);
  const [added, setAdded] = useState(false);
  const btn = useRef<HTMLButtonElement>(null);
  const firstSize = p.sizes.find((s) => p.in_stock[s]);
  const soldOut = !firstSize;
  const off = p.compare_at_price ? Math.round((1 - p.price / p.compare_at_price) * 100) : 0;
  const lowCount = p.sizes.filter((s) => p.low_stock?.[s]).length;

  const quickAdd = (e: React.MouseEvent) => {
    e.preventDefault();
    if (p.sizes.filter((s) => p.in_stock[s]).length > 1) return openQuickView(p); // let them pick a size
    flyToCart(btn.current, color?.hex);
    add(p, firstSize!, color?.name ?? null, 1);
    setAdded(true);
    setTimeout(() => setAdded(false), 1400);
    toast.success(`${p.name} added`, { description: p.category === "installations" ? "Trey will call to book your appointment" : `Size ${firstSize}`, action: { label: "View bag", onClick: () => useCart.getState().setOpen(true) } });
  };

  return (
    <motion.article
      initial={{ opacity: 0, y: 14 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.05, margin: "0px 0px 200px 0px" }}
      transition={{ duration: 0.5, delay: (index % 4) * 0.05, ease: [0.22, 1, 0.36, 1] }}
      className="group"
    >
      <div className="relative overflow-hidden rounded-[1.4rem] border border-line bg-surface shadow-card transition duration-500 ease-sv group-hover:-translate-y-1 group-hover:shadow-pop">
        <Link href={`/product/${p.slug}`} className="relative block aspect-[3/4]" aria-label={p.name}>
          <div className="h-full w-full transition-transform duration-[1200ms] ease-sv group-hover:scale-[1.06]">
            <ProductVisual image={p.images[0]} type={p.garment_type} color={color?.hex ?? "#ddd"} fit={p.fit} alt={p.name} />
          </div>
          {/* second photo fades in on hover, where there is one */}
          {p.images[1] && (
            <div className="absolute inset-0 opacity-0 transition-opacity duration-700 ease-sv can-hover:group-hover:opacity-100">
              <ProductVisual image={p.images[1]} type={p.garment_type} color={color?.hex ?? "#ddd"} fit={p.fit} alt="" />
            </div>
          )}
          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-1/3 bg-gradient-to-t from-black/25 to-transparent opacity-0 transition duration-500 can-hover:group-hover:opacity-100" />
        </Link>
        <div className="pointer-events-none absolute left-3 top-3 flex flex-col items-start gap-1.5">
          {off > 0 && <span className="rounded-full bg-ember px-2.5 py-1 text-[10px] font-bold text-white shadow-sm">-{off}%</span>}
          {p.is_new && !off && <span className="glass rounded-full px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider">New</span>}
          {soldOut && <span className="rounded-full bg-inverse px-2.5 py-1 text-[10px] font-bold text-inverse-fg">Sold out</span>}
        </div>
        <WishButton p={p} className="absolute right-3 top-3" />

        {!soldOut && (
          <div className="absolute inset-x-3 bottom-3 flex gap-2 transition-all duration-300 ease-sv can-hover:translate-y-3 can-hover:opacity-0 can-hover:group-focus-within:translate-y-0 can-hover:group-focus-within:opacity-100 can-hover:group-hover:translate-y-0 can-hover:group-hover:opacity-100">
            <button ref={btn} onClick={quickAdd} className={cn("glass flex h-10 flex-1 items-center justify-center gap-1.5 rounded-full text-[13px] font-semibold transition", added ? "!bg-emerald-500 !text-white" : "hover:!bg-inverse hover:!text-inverse-fg")} aria-label={`Add ${p.name} to bag`}>
              <AnimatePresence mode="wait" initial={false}>
                <motion.span key={added ? "y" : "n"} initial={{ y: 8, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: -8, opacity: 0 }} className="flex items-center gap-1.5">
                  {added ? <Check className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
                  <span className="hidden sm:inline">{added ? "Added" : p.category === "installations" ? "Book" : "Add to bag"}</span>
                </motion.span>
              </AnimatePresence>
            </button>
            <button onClick={(e) => { e.preventDefault(); openQuickView(p); }} className="glass grid h-10 w-10 shrink-0 place-items-center rounded-full transition hover:!bg-inverse hover:!text-inverse-fg" aria-label={`Quick view ${p.name}`}>
              <Eye className="h-4 w-4" />
            </button>
          </div>
        )}
      </div>
      <div className="mt-3 px-1">
        <p className="mb-0.5 text-[10.5px] font-semibold uppercase tracking-[.1em] text-fg-subtle">{CATEGORY_LABEL[p.category] ?? p.category}</p>
        <Link href={`/product/${p.slug}`} className="line-clamp-1 text-sm font-semibold transition hover:text-ember sm:text-[15px]">
          {p.name}
        </Link>
        <div className="mt-0.5 flex flex-wrap items-baseline gap-x-2">
          <p className={cn("font-bold tabular-nums", off > 0 && "text-ember")}>{money(p.price)}</p>
          {p.compare_at_price && <p className="text-xs text-fg-subtle line-through">{money(p.compare_at_price)}</p>}
        </div>
        <div className="mt-2 flex flex-wrap items-center gap-1.5">
          {p.category !== "installations" && p.colors.map((c) => (
            <button
              key={c.name}
              onClick={() => setColor(c)}
              className={cn("h-4 w-4 rounded-full ring-offset-2 ring-offset-canvas transition", color?.name === c.name ? "ring-2 ring-fg" : "ring-1 ring-line hover:ring-fg/40")}
              style={{ background: c.hex }}
              aria-label={c.name}
              title={c.name}
            />
          ))}
          {lowCount > 0 && !soldOut && <span className="ml-auto text-[11px] font-semibold text-ember">Low stock</span>}
        </div>
      </div>
    </motion.article>
  );
}

export function ProductSkeleton() {
  return (
    <div>
      <div className="skeleton aspect-[3/4] !rounded-[1.5rem]" />
      <div className="skeleton mt-3 h-4 w-2/3 !rounded-md" />
      <div className="skeleton mt-2 h-4 w-1/3 !rounded-md" />
    </div>
  );
}
