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
import { SheetHandle, useSheetDrag } from "@/components/ui/sheet";

const EVT = "trey:quickview";
export const openQuickView = (p: Product) => window.dispatchEvent(new CustomEvent(EVT, { detail: p }));

/** Quick view: pick colour, size and quantity without leaving the grid. */
export function QuickView() {
  const [p, setP] = useState<Product | null>(null);
  const sheet = useSheetDrag(() => setP(null));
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
          <div className="pointer-events-none fixed inset-0 z-[86] flex items-end justify-center sm:items-center sm:p-6">
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-label={`Quick view: ${p.name}`}
              initial={{ opacity: 0, y: 40, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 30, scale: 0.98 }}
              transition={{ type: "spring", damping: 30, stiffness: 320 }}
              {...sheet.motionProps}
              className="pointer-events-auto relative flex max-h-[92dvh] w-full max-w-3xl flex-col overflow-hidden rounded-t-[2rem] border border-line bg-surface shadow-pop sm:grid sm:max-h-[88dvh] sm:grid-cols-[1fr_1.1fr] sm:rounded-[2rem]"
            >
              <SheetHandle {...sheet.handleProps} className="absolute inset-x-0 top-0 z-10 [&>span]:bg-white/80 [&>span]:shadow" />
              <div className="relative aspect-[4/5] max-h-[38dvh] w-full shrink-0 sm:max-h-none">
                <ProductVisual image={p.images[0]} type={p.garment_type} color={color?.hex ?? "#ddd"} fit={p.fit} alt={p.name} sizes="(min-width:640px) 40vw, 100vw" priority />
              </div>
              <div className="flex min-h-0 flex-col overflow-y-auto overscroll-contain p-5 sm:p-7" style={{ paddingBottom: "max(1.25rem, env(safe-area-inset-bottom))" }}>
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-[.08em] text-fg-subtle">{isHair(p.category) ? CATEGORY_LABEL[p.category] : `${p.gender} · ${p.fit} fit`}</p>
                    <h2 className="mt-1 font-display text-2xl font-bold leading-tight">{p.name}</h2>
                  </div>
                  <button onClick={() => setP(null)} className="icon-btn shrink-0" aria-label="Close"><X className="h-4 w-4" /></button>
                </div>
                <div className="mt-2 flex items-baseline gap-2">
                  <p className="font-display text-2xl font-bold">{money(p.price)}</p>
                  {p.compare_at_price && <p className="text-fg-subtle line-through">{money(p.compare_at_price)}</p>}
                </div>
                {p.colors.length > 0 && p.category !== "installations" && (
                  <div className="mt-5">
                    <p className="label">Colour · <span className="normal-case tracking-normal text-fg">{color?.name}</span></p>
                    <div className="flex gap-2">
                      {p.colors.map((c, i) => (
                        <button key={c.name} onClick={() => setColorIdx(i)} className={cn("h-8 w-8 rounded-full ring-offset-2 ring-offset-surface transition", colorIdx === i ? "ring-2 ring-ember" : "ring-1 ring-line")} style={{ background: c.hex }} aria-label={c.name} />
                      ))}
                    </div>
                  </div>
                )}
                <motion.div key={shake} animate={shake ? { x: [0, -8, 8, -5, 5, 0] } : undefined} transition={{ duration: 0.4 }} className={cn("mt-5", p.category === "installations" && "hidden")}>
                  <div className="flex items-center justify-between">
                    <p className={cn("label", shake && !size && "!text-rose-600")}>{shake && !size ? `Please choose a ${p.category === "wigs" ? "length" : "size"}` : p.category === "wigs" ? "Length" : "Size"}</p>
                    {rec && <button onClick={() => setSize(rec)} className="mb-1.5 flex items-center gap-1 text-xs font-semibold text-ember"><Ruler className="h-3.5 w-3.5" /> Your size: {rec}</button>}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {p.sizes.map((s) => {
                      const ok = p.in_stock[s];
                      return (
                        <button key={s} disabled={!ok} onClick={() => setSize(s)} className={cn("relative h-11 min-w-12 rounded-xl border px-3 text-sm font-semibold transition", size === s ? "border-inverse bg-inverse text-inverse-fg" : "border-line bg-surface hover:border-fg/40", !ok && "cursor-not-allowed text-fg-subtle line-through opacity-60")}>
                          {sizeLabel(p.category, s)}
                          {ok && p.low_stock?.[s] && <span className="absolute -right-1 -top-1 h-2.5 w-2.5 rounded-full bg-ember ring-2 ring-surface" />}
                        </button>
                      );
                    })}
                  </div>
                  {size && p.low_stock?.[size] && <p className="mt-2 text-xs font-semibold text-ember">Only a few left in {sizeLabel(p.category, size)}</p>}
                </motion.div>
                <div className="mt-6 flex items-center gap-2">
                  <QtyStepper value={qty} onChange={setQty} />
                  <button ref={btn} onClick={submit} className={cn("btn-ember flex-1", added && "!bg-none !bg-emerald-500")}>
                    {added ? <><Check className="h-4 w-4" /> Added</> : <><ShoppingBag className="h-4 w-4" /> {p.category === "installations" ? "Book" : "Add"} · {money(p.price * qty)}</>}
                  </button>
                </div>
                <Link href={`/product/${p.slug}`} onClick={() => setP(null)} className="mt-4 inline-flex items-center gap-1 text-sm font-semibold text-fg-muted hover:text-ember">
                  Full details <ArrowRight className="h-4 w-4" />
                </Link>
              </div>
            </motion.div>
          </div>
        </>
      )}
    </AnimatePresence>
  );
}
