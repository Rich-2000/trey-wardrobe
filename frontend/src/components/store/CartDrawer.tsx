"use client";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowRight, Lock, RefreshCw, ShoppingBag, Trash2, Truck, X } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { CountUp } from "@/components/ui/motion";
import { QtyStepper } from "@/components/ui/QtyStepper";
import { getLiveProducts } from "@/lib/api";
import { cn, money, sizeLabel } from "@/lib/format";
import { useStoreSettings } from "@/lib/hooks";
import { cartCount, cartSubtotal, syncCart, useCart } from "@/lib/store";
import { ProductVisual } from "./ProductVisual";

export function CartDrawer() {
  const { lines, open, setOpen, setQty, remove } = useCart();
  const settings = useStoreSettings();
  const [syncing, setSyncing] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    // live check: prices and stock may have changed since items were added
    const slugs = Array.from(new Set(useCart.getState().lines.map((l) => l.slug)));
    if (slugs.length) {
      setSyncing(true);
      getLiveProducts(slugs).then((live) => {
        setSyncing(false);
        if (!live) return;
        syncCart(live).forEach((n) => toast.info(n));
      });
    }
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [open, setOpen]);

  const subtotal = cartSubtotal(lines);
  const threshold = settings.free_delivery_threshold || 0;
  const left = Math.max(0, threshold - subtotal);
  const pct = threshold ? Math.min(100, (subtotal / threshold) * 100) : 100;

  const removeWithUndo = (key: string) => {
    const line = useCart.getState().lines.find((l) => l.key === key);
    const idx = useCart.getState().lines.findIndex((l) => l.key === key);
    remove(key);
    if (!line) return;
    toast(`${line.name} removed`, {
      action: { label: "Undo", onClick: () => useCart.setState((s) => { const next = [...s.lines]; next.splice(Math.min(idx, next.length), 0, line); return { lines: next }; }) },
      duration: 5000,
    });
  };

  // phones and tablets: swipe the bag to the right to close it
  const [touch, setTouch] = useState(false);
  useEffect(() => setTouch(window.matchMedia("(pointer: coarse)").matches), []);

  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.div className="fixed inset-0 z-[60] bg-black/40 backdrop-blur-sm" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setOpen(false)} />
          <motion.aside
            role="dialog"
            aria-label="Shopping bag"
            initial={{ x: "100%" }}
            animate={{ x: 0 }}
            exit={{ x: "100%" }}
            transition={{ type: "spring", damping: 34, stiffness: 340 }}
            drag={touch ? "x" : false}
            dragDirectionLock
            dragConstraints={{ left: 0, right: 0 }}
            dragElastic={{ left: 0, right: 0.6 }}
            onDragEnd={(_, info) => {
              if (info.offset.x > 110 || info.velocity.x > 600) setOpen(false);
            }}
            className="fixed inset-y-0 right-0 z-[61] flex w-full max-w-md flex-col border-l border-line bg-canvas shadow-2xl sm:rounded-l-[2rem]"
          >
            <div className="flex items-center justify-between border-b border-line px-6 pb-5" style={{ paddingTop: "calc(1.25rem + env(safe-area-inset-top))" }}>
              <div>
                <h2 className="flex items-center gap-2 font-display text-xl font-bold">
                  Your bag {syncing && <RefreshCw className="h-3.5 w-3.5 animate-spin text-fg-subtle" aria-label="Checking prices" />}
                </h2>
                <p className="text-xs text-fg-muted">{cartCount(lines)} item(s)</p>
              </div>
              <button onClick={() => setOpen(false)} className="icon-btn h-10 w-10 bg-surface transition hover:rotate-90" aria-label="Close bag">
                <X className="h-5 w-5" />
              </button>
            </div>

            {lines.length > 0 && threshold > 0 && (
              <div className="border-b border-line px-6 py-3.5">
                <p className="flex items-center gap-2 text-xs font-medium">
                  <Truck className={cn("h-4 w-4", left ? "text-fg-subtle" : "text-emerald-600")} />
                  {left > 0 ? <>Add <b className="tabular-nums">{money(left)}</b> more for free delivery</> : <b className="text-emerald-600">You’ve unlocked free delivery</b>}
                </p>
                <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-surface-2">
                  <motion.div className={cn("h-full rounded-full", left ? "bg-ember" : "bg-emerald-500")} initial={false} animate={{ width: `${pct}%` }} transition={{ type: "spring", stiffness: 120, damping: 20 }} />
                </div>
              </div>
            )}

            {lines.length === 0 ? (
              <div className="flex flex-1 flex-col items-center justify-center gap-4 p-8 text-center">
                <motion.div initial={{ scale: 0.8, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="grid h-20 w-20 place-items-center rounded-full border border-line bg-surface shadow-card">
                  <ShoppingBag className="h-8 w-8 text-fg-subtle" />
                </motion.div>
                <p className="font-display text-lg font-semibold">Your bag is empty</p>
                <p className="text-sm text-fg-muted">New pieces land every week.</p>
                <Link href="/shop?sort=newest" onClick={() => setOpen(false)} className="btn-ember mt-2">
                  Shop new in <ArrowRight className="h-4 w-4" />
                </Link>
              </div>
            ) : (
              <>
                <ul className="scroll-thin flex-1 space-y-3 overflow-y-auto p-4">
                  <AnimatePresence initial={false}>
                    {lines.map((l) => (
                      <motion.li
                        key={l.key}
                        layout
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, x: 60, height: 0, marginTop: 0, paddingTop: 0, paddingBottom: 0 }}
                        transition={{ duration: 0.25 }}
                        className="flex gap-3 overflow-hidden rounded-3xl border border-line bg-surface p-3"
                      >
                        <Link href={`/product/${l.slug}`} onClick={() => setOpen(false)} className="h-28 w-20 shrink-0 overflow-hidden rounded-2xl">
                          <ProductVisual image={l.image} type={l.garmentType} color={l.colorHex ?? "#ddd"} alt={l.name} sizes="80px" />
                        </Link>
                        <div className="flex min-w-0 flex-1 flex-col">
                          <div className="flex items-start justify-between gap-2">
                            <p className="line-clamp-2 text-sm font-semibold">{l.name}</p>
                            <button onClick={() => removeWithUndo(l.key)} className="icon-btn -mr-1 -mt-1 h-8 w-8 hover:!text-rose-500" aria-label={`Remove ${l.name}`}>
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                          <p className="mt-0.5 text-xs text-fg-muted">{l.category === "installations" ? "Installation" : `${l.category === "wigs" ? "Length" : "Size"} ${sizeLabel(l.category, l.size)}`}{l.color && l.category !== "installations" ? ` · ${l.color}` : ""}</p>
                          <div className="mt-auto flex items-center justify-between">
                            <QtyStepper value={l.quantity} onChange={(q) => setQty(l.key, q)} small />
                            <p className="text-sm font-bold tabular-nums"><CountUp value={l.price * l.quantity} format={money} duration={0.35} /></p>
                          </div>
                        </div>
                      </motion.li>
                    ))}
                  </AnimatePresence>
                </ul>
                <div className="space-y-3 border-t border-line bg-surface/80 p-5 backdrop-blur safe-bottom">
                  <div className="flex items-center justify-between text-sm">
                    <span className="text-fg-muted">Subtotal</span>
                    <span className="font-display text-xl font-bold"><CountUp value={subtotal} format={money} duration={0.4} /></span>
                  </div>
                  <p className="text-xs text-fg-muted">Delivery calculated at checkout. Pay securely by mobile money or bank transfer.</p>
                  <Link href="/checkout" onClick={() => setOpen(false)} className="btn-ember w-full">
                    <Lock className="h-4 w-4" /> Checkout securely
                  </Link>
                  <button onClick={() => setOpen(false)} className="w-full text-center text-xs font-semibold text-fg-muted hover:text-fg">Continue shopping</button>
                </div>
              </>
            )}
          </motion.aside>
        </>
      )}
    </AnimatePresence>
  );
}
