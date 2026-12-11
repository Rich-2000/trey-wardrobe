"use client";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowRight, Check, Ruler, ShoppingBag, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { flyToCart } from "@/components/ui/motion";
import { QtyStepper } from "@/components/ui/QtyStepper";
import { recommendSize } from "@/lib/fit";
import { CATEGORY_LABEL, cn, isHair, money, sizeLabel } from "@/lib/format";
import { useAvatar, useCart } from "@/lib/store";
import type { Product } from "@/lib/types";
import { ProductVisual } from "./ProductVisual";
import { DialogLayer, dialogMotion } from "@/components/ui/dialog";

const EVT = "trey:quickview";
export const openQuickView = (p: Product) => window.dispatchEvent(new CustomEvent(EVT, { detail: p }));

/** Quick view: pick colour, size and quantity without leaving the grid. */
export function QuickView() {
  const [p, setP] = useState<Product | null>(null);
  const [size, setSize] = useState<string | null>(null);
  const [colorIdx, setColorIdx] = useState(0);
  const [qty, setQty] = useState(1);
  const [added, setAdded] = useState(false);
  const [shake, setShake] = useState(0);
  const btn = useRef<HTMLButtonElement>(null);
  const add = useCart((s) => s.add);
  const avatar = useAvatar((s) => s.avatar);
  const saved = useAvatar((s) => s.saved);

  useEffect(() => {
    const h = (e: Event) => { const np = (e as CustomEvent).detail as Product; setP(np); setSize(np.sizes.length === 1 && np.in_stock[np.sizes[0]] ? np.sizes[0] : null); setColorIdx(0); setQty(1); setAdded(false); };
    window.addEventListener(EVT, h);
    return () => window.removeEventListener(EVT, h);
  }, []);
  useEffect(() => {
    if (!p) return;
    document.body.style.overflow = "hidden";
    const k = (e: KeyboardEvent) => e.key === "Escape" && setP(null);
    document.addEventListener("keydown", k);
    return () => { document.body.style.overflow = ""; document.removeEventListener("keydown", k); };
  }, [p]);

  const rec = useMemo(() => (p && saved ? recommendSize(avatar, p.sizes.filter((s) => p.in_stock[s]), p.garment_type, p.fit) : null), [p, avatar, saved]);
  const color = p?.colors[colorIdx];

  const submit = () => {
    if (!p) return;
    if (!size) { setShake((n) => n + 1); return; }
    flyToCart(btn.current, color?.hex);
    add(p, size, color?.name ?? null, qty);
    setAdded(true);
    toast.success(`${qty} × ${p.name} added`, { description: p.category === "installations" ? "Trey will call to book your appointment" : `${p.category === "wigs" ? "Length" : "Size"} ${sizeLabel(p.category, size)}`, action: { label: "View bag", onClick: () => useCart.getState().setOpen(true) } });
    setTimeout(() => setP(null), 650);
  };

  return (
    <AnimatePresence>
      {p && (
        <>
          <motion.div className="fixed inset-0 z-[85] bg-black/45 backdrop-blur-sm" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setP(null)} />
          {/* Centred on every screen. Phones get a compact "quick add" card (small thumbnail, not a
              full-height photo) like Zara, H&M and ASOS; tablets and desktop keep the two-column view. */}
          <DialogLayer className="z-[86]">
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-label={`Quick view: ${p.name}`}
              {...dialogMotion}
              className="relative flex w-full max-w-[24rem] flex-col overflow-hidden rounded-[1.75rem] border border-line bg-surface shadow-pop sm:grid sm:max-h-[min(88dvh,46rem)] sm:max-w-3xl sm:grid-cols-[1fr_1.1fr] sm:rounded-[2rem]"
            >
              <div className="relative hidden aspect-[4/5] w-full sm:block">
                <ProductVisual image={p.images[0]} type={p.garment_type} color={color?.hex ?? "#ddd"} fit={p.fit} alt={p.name} sizes="40vw" priority />
              </div>
              <div className="flex min-h-0 flex-col overflow-y-auto overscroll-contain p-4 sm:p-7">
                <div className="flex items-start gap-3">
                  <div className="relative h-[5.5rem] w-[4.4rem] shrink-0 overflow-hidden rounded-xl bg-surface-2 sm:hidden">
                    <ProductVisual image={p.images[0]} type={p.garment_type} color={color?.hex ?? "#ddd"} fit={p.fit} alt={p.name} sizes="72px" priority />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[11px] font-semibold uppercase tracking-[.08em] text-fg-subtle">{isHair(p.category) ? CATEGORY_LABEL[p.category] : `${p.gender} · ${p.fit} fit`}</p>
                    <h2 className="mt-0.5 line-clamp-2 font-display text-[17px] font-bold leading-snug sm:mt-1 sm:text-2xl sm:leading-tight">{p.name}</h2>
                    <div className="mt-1 flex items-baseline gap-2 sm:mt-2">
                      <p className="font-display text-lg font-bold sm:text-2xl">{money(p.price)}</p>
                      {p.compare_at_price && <p className="text-sm text-fg-subtle line-through sm:text-base">{money(p.compare_at_price)}</p>}
                    </div>
                  </div>
                  <button onClick={() => setP(null)} className="icon-btn -mr-1 -mt-1 shrink-0" aria-label="Close"><X className="h-4 w-4" /></button>
                </div>
                {p.colors.length > 0 && p.category !== "installations" && (
                  <div className="mt-4 sm:mt-5">
                    <p className="label">Colour · <span className="normal-case tracking-normal text-fg">{color?.name}</span></p>
                    <div className="flex gap-2">
                      {p.colors.map((c, i) => (
                        <button key={c.name} onClick={() => setColorIdx(i)} className={cn("h-7 w-7 rounded-full ring-offset-2 sm:h-8 sm:w-8 ring-offset-surface transition", colorIdx === i ? "ring-2 ring-ember" : "ring-1 ring-line")} style={{ background: c.hex }} aria-label={c.name} />
                      ))}
                    </div>
                  </div>
                )}
                <motion.div key={shake} animate={shake ? { x: [0, -8, 8, -5, 5, 0] } : undefined} transition={{ duration: 0.4 }} className={cn("mt-4 sm:mt-5", p.category === "installations" && "hidden")}>
                  <div className="flex items-center justify-between">
                    <p className={cn("label", shake && !size && "!text-rose-600")}>{shake && !size ? `Please choose a ${p.category === "wigs" ? "length" : "size"}` : p.category === "wigs" ? "Length" : "Size"}</p>
                    {rec && <button onClick={() => setSize(rec)} className="mb-1.5 flex items-center gap-1 text-xs font-semibold text-ember"><Ruler className="h-3.5 w-3.5" /> Your size: {rec}</button>}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {p.sizes.map((s) => {
                      const ok = p.in_stock[s];
                      return (
                        <button key={s} disabled={!ok} onClick={() => setSize(s)} className={cn("relative h-10 min-w-11 rounded-xl border px-3 text-sm font-semibold transition sm:h-11 sm:min-w-12", size === s ? "border-inverse bg-inverse text-inverse-fg" : "border-line bg-surface hover:border-fg/40", !ok && "cursor-not-allowed text-fg-subtle line-through opacity-60")}>
                          {sizeLabel(p.category, s)}
                          {ok && p.low_stock?.[s] && <span className="absolute -right-1 -top-1 h-2.5 w-2.5 rounded-full bg-ember ring-2 ring-surface" />}
                        </button>
                      );
                    })}
                  </div>
                  {size && p.low_stock?.[size] && <p className="mt-2 text-xs font-semibold text-ember">Only a few left in {sizeLabel(p.category, size)}</p>}
                </motion.div>
                <div className="mt-5 flex items-center gap-2 sm:mt-6">
                  <QtyStepper value={qty} onChange={setQty} />
                  <button ref={btn} onClick={submit} className={cn("btn-ember flex-1", added && "!bg-none !bg-emerald-500")}>
                    {added ? <><Check className="h-4 w-4" /> Added</> : <><ShoppingBag className="h-4 w-4" /> {p.category === "installations" ? "Book" : "Add"} · {money(p.price * qty)}</>}
                  </button>
                </div>
                <Link href={`/product/${p.slug}`} onClick={() => setP(null)} className="mt-3 inline-flex items-center gap-1 self-start text-sm font-semibold text-fg-muted hover:text-ember sm:mt-4">
                  Full details <ArrowRight className="h-4 w-4" />
                </Link>
              </div>
            </motion.div>
          </DialogLayer>
        </>
      )}
    </AnimatePresence>
  );
}
