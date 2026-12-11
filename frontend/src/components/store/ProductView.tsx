"use client";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import { CalendarCheck, Check, ChevronDown, ChevronRight, CircleCheck, Ruler, Share2, ShoppingBag, Smartphone, Truck } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { WishButton, ProductCard } from "@/components/store/ProductCard";
import { DialogLayer, dialogMotion } from "@/components/ui/dialog";
import { ProductVisual } from "@/components/store/ProductVisual";
import { RecentlyViewed } from "@/components/store/RecentlyViewed";
import { ShareSheet } from "@/components/store/ShareSheet";
import { TryOnStudio } from "@/components/store/TryOnStudio";
import { flyToCart } from "@/components/ui/motion";
import { QtyStepper } from "@/components/ui/QtyStepper";
import { getProduct } from "@/lib/api";
import { recommendSize, SHOE_CHART, SIZE_CHART } from "@/lib/fit";
import { CATEGORY_LABEL, cn, isHair, money, sizeLabel } from "@/lib/format";
import { CATALOGUE_EVENT } from "@/lib/hooks";
import { useAvatar, useCart, useRecent } from "@/lib/store";
import type { Product } from "@/lib/types";

function deliveryWindow() {
  const add = (d: number) => { const t = new Date(); let n = 0; while (n < d) { t.setDate(t.getDate() + 1); if (t.getDay() !== 0) n++; } return t; };
  const f = (d: Date) => d.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" });
  return `${f(add(1))} – ${f(add(3))}`;
}

/** Image with a cursor-following zoom on desktop. */
function ZoomImage({ p, color, index }: { p: Product; color: string; index: number }) {
  const [zoom, setZoom] = useState(false);
  const [origin, setOrigin] = useState("50% 50%");
  return (
    <div
      className="relative h-full w-full cursor-zoom-in overflow-hidden"
      onMouseEnter={() => setZoom(true)}
      onMouseLeave={() => setZoom(false)}
      onMouseMove={(e) => {
        const r = e.currentTarget.getBoundingClientRect();
        setOrigin(`${((e.clientX - r.left) / r.width) * 100}% ${((e.clientY - r.top) / r.height) * 100}%`);
      }}
    >
      <div className="h-full w-full transition-transform duration-300 ease-out" style={{ transform: zoom ? "scale(1.8)" : "scale(1)", transformOrigin: origin }}>
        <ProductVisual image={p.images[index] ?? p.images[0]} type={p.garment_type} color={color} fit={p.fit} alt={p.name} sizes="(min-width:1024px) 55vw, 100vw" priority />
      </div>
    </div>
  );
}

function Accordion({ title, children, defaultOpen = false }: { title: string; children: React.ReactNode; defaultOpen?: boolean }) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className="border-b border-line">
      <button onClick={() => setOpen((o) => !o)} aria-expanded={open} className="flex w-full items-center justify-between py-4 text-left text-sm font-semibold">
        {title}
        <ChevronDown className={cn("h-4 w-4 transition-transform duration-300 ease-sv", open && "rotate-180")} />
      </button>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }} className="overflow-hidden">
            <div className="pb-4 text-sm leading-relaxed text-fg-muted">{children}</div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

export function ProductView({ slug }: { slug: string }) {
  const [data, setData] = useState<{ product: Product; related: Product[] } | null | undefined>(undefined);
  const [size, setSize] = useState<string | null>(null);
  const [colorIdx, setColorIdx] = useState(0);
  const [imgIdx, setImgIdx] = useState(0);
  const [qty, setQty] = useState(1);
  const [fitOpen, setFitOpen] = useState(false);
  const [added, setAdded] = useState(false);
  const [shake, setShake] = useState(0);
  const [showSticky, setShowSticky] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const add = useCart((s) => s.add);
  const addBtn = useRef<HTMLButtonElement>(null);
  const buyBox = useRef<HTMLDivElement>(null);
  const avatar = useAvatar((s) => s.avatar);
  const avatarSaved = useAvatar((s) => s.saved);
  const pushRecent = useRecent((s) => s.push);

  useEffect(() => {
    let alive = true;
    const load = () => getProduct(slug).then((d) => alive && setData(d));
    load();
    window.addEventListener(CATALOGUE_EVENT, load); // live stock / price updates
    return () => { alive = false; window.removeEventListener(CATALOGUE_EVENT, load); };
  }, [slug]);
  useEffect(() => { if (data?.product) pushRecent(data.product.slug); }, [data?.product, pushRecent]);
  useEffect(() => {
    const el = buyBox.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => setShowSticky(!e.isIntersecting && e.boundingClientRect.top < 0), { threshold: 0 });
    io.observe(el);
    return () => io.disconnect();
  }, [data]);
  // tells floating buttons (back-to-top) to move up while the sticky add-to-bag bar is on screen
  useEffect(() => {
    document.documentElement.toggleAttribute("data-sticky-bar", showSticky);
    return () => document.documentElement.removeAttribute("data-sticky-bar");
  }, [showSticky]);

  const p = data?.product;
  const color = p?.colors[colorIdx] ?? p?.colors[0];
  const rec = useMemo(() => (p && avatarSaved ? recommendSize(avatar, p.sizes.filter((s) => p.in_stock[s]), p.garment_type, p.fit) : null), [p, avatar, avatarSaved]);
  useEffect(() => { if (size && p && !p.in_stock[size]) setSize(null); }, [p, size]);
  // single-option products (installations) are ready to add without picking anything
  useEffect(() => { if (p && p.sizes.length === 1 && p.in_stock[p.sizes[0]]) setSize(p.sizes[0]); }, [p]);

  if (data === undefined)
    return (
      <div className="container grid gap-8 pt-6 lg:grid-cols-2">
        <div className="skeleton aspect-[4/5] !rounded-[2rem]" />
        <div className="space-y-4"><div className="skeleton h-10 w-2/3" /><div className="skeleton h-6 w-1/3" /><div className="skeleton h-40 w-full" /></div>
      </div>
    );
  if (!p)
    return (
      <div className="container pt-20 text-center">
        <p className="font-display text-3xl font-bold">This piece has moved on</p>
        <Link href="/shop" className="btn-primary mt-6">Back to shop</Link>
      </div>
    );

  const gallery = p.images.length ? p.images : [null];
  const canAdd = !!size && p.in_stock[size];
  const soldOut = !p.sizes.some((s) => p.in_stock[s]);
  const off = p.compare_at_price ? Math.round((1 - p.price / p.compare_at_price) * 100) : 0;
  const hair = isHair(p.category);
  const isInstall = p.category === "installations";
  const isShoe = p.garment_type === "accessory" && !hair; // shoes & accessories: no body-measurement fit tools
  const sizeWord = p.category === "wigs" ? "length" : "size";

  const addToBag = (from?: HTMLElement | null) => {
    if (!size) { setShake((n) => n + 1); toast.error(`Please choose a ${sizeWord}`); return; }
    flyToCart(from ?? addBtn.current, color?.hex);
    add(p, size, color?.name ?? null, qty);
    setAdded(true);
    setTimeout(() => setAdded(false), 1600);
    toast.success(`${qty} × ${p.name} added to your bag`, { description: isInstall ? "Trey will call to book your appointment" : `${sizeWord === "length" ? "Length" : "Size"} ${sizeLabel(p.category, size)}`, action: { label: "View bag", onClick: () => useCart.getState().setOpen(true) } });
  };
  const share = () => setShareOpen(true);

  return (
    <div className="container pt-4">
      <nav aria-label="Breadcrumb" className="flex items-center gap-1 text-xs text-fg-muted">
        <Link href="/" className="hover:text-fg">Home</Link><ChevronRight className="h-3 w-3" />
        <Link href={`/shop?category=${p.category}`} className="hover:text-fg">{CATEGORY_LABEL[p.category]}</Link><ChevronRight className="h-3 w-3" />
        <span className="truncate text-fg">{p.name}</span>
      </nav>
      <div className="mt-4 grid gap-8 lg:grid-cols-[1.15fr_1fr] lg:gap-14">
        <div className="lg:sticky lg:top-28 lg:self-start">
          <div className="relative aspect-[4/5] overflow-hidden rounded-[2rem] border border-line bg-surface">
            <AnimatePresence mode="wait">
              <motion.div key={`${imgIdx}-${colorIdx}`} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.25 }} className="h-full w-full">
                <ZoomImage p={p} color={color?.hex ?? "#ddd"} index={imgIdx} />
              </motion.div>
            </AnimatePresence>
            <div className="absolute right-4 top-4 flex flex-col gap-2">
              <WishButton p={p} size="lg" />
              <button onClick={share} className="glass grid h-12 w-12 place-items-center rounded-full transition active:scale-90" aria-label="Share"><Share2 className="h-5 w-5" /></button>
            </div>
            {off > 0 && <span className="absolute left-4 top-4 rounded-full bg-ember px-3 py-1 text-xs font-bold text-white">-{off}%</span>}
          </div>
          {gallery.length > 1 && (
            <div className="mt-3 flex gap-2">
              {gallery.map((g, i) => (
                <button key={i} onClick={() => setImgIdx(i)} className={cn("h-24 w-20 overflow-hidden rounded-xl border-2 transition", imgIdx === i ? "border-ember" : "border-transparent opacity-70 hover:opacity-100")}>
                  <ProductVisual image={g} type={p.garment_type} color={color?.hex ?? "#ddd"} alt="" sizes="80px" />
                </button>
              ))}
            </div>
          )}
        </div>

        <div>
          <div className="flex flex-wrap gap-2">
            {p.is_new && <span className="rounded-full bg-inverse px-3 py-1 text-xs font-semibold text-inverse-fg">New</span>}
            {hair ? (
              <span className="rounded-full border border-line bg-surface px-3 py-1 text-xs font-semibold">{CATEGORY_LABEL[p.category]}</span>
            ) : (
              <>
                <span className="rounded-full border border-line bg-surface px-3 py-1 text-xs font-semibold capitalize">{p.gender}</span>
                <span className="rounded-full border border-line bg-surface px-3 py-1 text-xs font-semibold capitalize">{p.fit} fit</span>
              </>
            )}
          </div>
          <h1 className="mt-4 font-display text-4xl font-bold leading-tight tracking-tight md:text-5xl">{p.name}</h1>
          <div className="mt-3 flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <p className={cn("font-display text-3xl font-bold tabular-nums", off && "text-ember")}>{money(p.price)}</p>
            {p.compare_at_price && <p className="text-lg text-fg-subtle line-through">{money(p.compare_at_price)}</p>}
            {off > 0 && <span className="rounded-full bg-ember-50 px-2 py-0.5 text-xs font-bold text-ember-700">Save {money(p.compare_at_price! - p.price)}</span>}
          </div>

          <div ref={buyBox}>
            {p.colors.length > 0 && !isInstall && (
              <div className="mt-7">
                <p className="label">Colour · <span className="normal-case tracking-normal text-fg">{color?.name}</span></p>
                <div className="flex gap-2">
                  {p.colors.map((c, i) => (
                    <button key={c.name} onClick={() => setColorIdx(i)} className={cn("h-10 w-10 rounded-full ring-offset-2 ring-offset-canvas transition", colorIdx === i ? "scale-105 ring-2 ring-ember" : "ring-1 ring-line hover:ring-fg/40")} style={{ background: c.hex }} aria-label={c.name} />
                  ))}
                </div>
              </div>
            )}

            {isInstall && (
              <div className="mt-7 flex items-start gap-3 rounded-2xl border border-line bg-surface p-4 text-sm">
                <CalendarCheck className="mt-0.5 h-5 w-5 shrink-0 text-ember" />
                <span><b className="block">Book now, choose your time after</b><span className="text-fg-muted">Once you order, Trey calls you to agree a day and time. Bring your own unit or add a wig from the shop.</span></span>
              </div>
            )}
            <motion.div key={shake} animate={shake ? { x: [0, -8, 8, -5, 5, 0] } : undefined} transition={{ duration: 0.4 }} className={cn("mt-7", isInstall && "hidden")}>
              <div className="flex items-center justify-between">
                <p className={cn("label", shake > 0 && !size && "!text-rose-600")}>{shake > 0 && !size ? `Please choose a ${sizeWord}` : hair ? "Length" : "Size"}</p>
                {hair ? (
                  <span className="mb-1.5 flex items-center gap-1 text-xs font-semibold text-fg-muted"><Ruler className="h-3.5 w-3.5" /> Inches, measured straight</span>
                ) : isShoe ? (
                  <span className="mb-1.5 flex items-center gap-1 text-xs font-semibold text-fg-muted"><Ruler className="h-3.5 w-3.5" /> EU sizes: guide below</span>
                ) : (
                  <button onClick={() => setFitOpen(true)} className="mb-1.5 flex items-center gap-1 text-xs font-semibold text-ember hover:underline">
                    <Ruler className="h-3.5 w-3.5" /> {rec ? `Recommended: ${rec}` : "Find my size"}
                  </button>
                )}
              </div>
              <div className="flex flex-wrap gap-2">
                {p.sizes.map((s) => {
                  const ok = p.in_stock[s];
                  return (
                    <button
                      key={s}
                      disabled={!ok}
                      onClick={() => setSize(s)}
                      className={cn(
                        "relative h-12 min-w-14 rounded-2xl border px-4 font-semibold transition active:scale-95",
                        size === s ? "border-inverse bg-inverse text-inverse-fg" : "border-line bg-surface hover:border-fg/40",
                        !ok && "cursor-not-allowed text-fg-subtle line-through opacity-60",
                        rec === s && size !== s && ok && "border-ember/60"
                      )}
                    >
                      {sizeLabel(p.category, s)}
                      {ok && p.low_stock?.[s] && <span className="absolute -right-1 -top-1 h-2.5 w-2.5 rounded-full bg-ember ring-2 ring-canvas" title="Only a few left" />}
                    </button>
                  );
                })}
              </div>
              <AnimatePresence>
                {size && p.low_stock?.[size] && (
                  <motion.p initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="mt-2 flex items-center gap-1.5 text-xs font-semibold text-ember">
                    <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-ember" /> Only a few left in {sizeLabel(p.category, size)}; order soon
                  </motion.p>
                )}
              </AnimatePresence>
            </motion.div>

            <div className="mt-7 flex flex-wrap items-center gap-3">
              <QtyStepper value={qty} onChange={setQty} />
              <motion.button ref={addBtn} whileTap={{ scale: 0.97 }} onClick={() => addToBag()} disabled={soldOut} className={cn("btn-ember flex-1", added && "!bg-none !bg-emerald-500")}>
                <AnimatePresence mode="wait" initial={false}>
                  <motion.span key={added ? "a" : soldOut ? "s" : "n"} initial={{ y: 10, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: -10, opacity: 0 }} className="flex items-center gap-2">
                    {added ? <><Check className="h-4 w-4" /> Added to bag</> : soldOut ? (isInstall ? "Fully booked" : "Sold out") : <><ShoppingBag className="h-4 w-4" /> {isInstall ? "Book install" : "Add to bag"} · {money(p.price * qty)}</>}
                  </motion.span>
                </AnimatePresence>
              </motion.button>
            </div>
          </div>

          <div className="mt-6 grid gap-2 sm:grid-cols-2">
            <div className="flex items-start gap-3 rounded-2xl border border-line bg-surface p-3.5 text-sm">
              {isInstall ? <CalendarCheck className="mt-0.5 h-5 w-5 shrink-0 text-ember" /> : <Truck className="mt-0.5 h-5 w-5 shrink-0 text-ember" />}
              {isInstall
                ? <span><b className="block">By appointment in Accra</b><span className="text-xs text-fg-muted">Trey calls you to confirm the day and time</span></span>
                : <span><b className="block">Delivery {deliveryWindow()}</b><span className="text-xs text-fg-muted">Or pick up from Trey in Accra</span></span>}
            </div>
            <div className="flex items-start gap-3 rounded-2xl border border-line bg-surface p-3.5 text-sm">
              <Smartphone className="mt-0.5 h-5 w-5 shrink-0 text-ember" />
              <span><b className="block">Pay your way</b><span className="text-xs text-fg-muted">Mobile money or bank transfer · reserved the moment you order</span></span>
            </div>
          </div>

          <div className="mt-6 border-t border-line">
            <Accordion title="Description" defaultOpen>{p.description}</Accordion>
            <Accordion title={hair ? (isInstall ? "How booking works" : "Length & care") : isShoe ? "Size guide" : "Size & fit"}>
              {isInstall ? (
                <ol className="list-decimal space-y-1.5 pl-4">
                  <li>Book and pay for your install here.</li>
                  <li>Trey calls you to agree a day and time.</li>
                  <li>Come in with your wig, or add one from the shop to the same order.</li>
                </ol>
              ) : hair ? (
                <>
                  <p>Length is measured in inches with the hair pulled straight, from the top of the head to the ends. Curly and wavy textures look a little shorter once styled.</p>
                  <p className="mt-2">Want it installed? Add a <Link href="/shop?category=installations" className="font-semibold text-ember hover:underline">wig installation</Link> to the same order.</p>
                </>
              ) : isShoe ? (
                <>
                  <p className="mb-3">Measure your foot from heel to longest toe and pick the size that matches. Between sizes? Go up one.</p>
                  <div className="overflow-x-auto rounded-xl border border-line">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-surface-2"><tr><th className="px-3 py-2">EU</th><th>UK</th><th>Foot length</th></tr></thead>
                      <tbody className="divide-y divide-line">
                        {SHOE_CHART.filter(([eu]) => p.sizes.includes(eu)).map(([eu, uk, cm]) => (
                          <tr key={eu} className={cn(size === eu && "bg-ember-50 font-semibold text-fg")}><td className="px-3 py-2">{eu}</td><td>{uk}</td><td>{cm} cm</td></tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </>
              ) : (
                <>
                  <p className="mb-3">{p.fit === "oversized" ? "Relaxed, oversized cut; size down for a closer fit." : p.fit === "slim" ? "Slim, close-to-body cut; size up if you're between sizes." : "True to size with a regular fit."}</p>
                  <div className="overflow-x-auto rounded-xl border border-line">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-surface-2"><tr><th className="px-3 py-2">Size</th><th>Bust/chest</th><th>Waist</th><th>Hips</th></tr></thead>
                      <tbody className="divide-y divide-line">
                        {p.sizes.filter((sz) => SIZE_CHART[sz]).map((sz) => (
                          <tr key={sz} className={cn(rec === sz && "bg-ember-50 font-semibold text-fg")}><td className="px-3 py-2">{sz}</td><td>{SIZE_CHART[sz].bust} cm</td><td>{SIZE_CHART[sz].waist} cm</td><td>{SIZE_CHART[sz].hips} cm</td></tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <button onClick={() => setFitOpen(true)} className="mt-3 text-xs font-semibold text-ember hover:underline">Check the fit on your measurements →</button>
                </>
              )}
            </Accordion>
            {!isInstall && <Accordion title="Delivery & exchanges">Delivery across Ghana in 1–3 working days once payment is confirmed. Free delivery in Accra on orders above GH₵1,000. Wrong size? Exchange within 7 days, unworn with tags attached.</Accordion>}
          </div>
          <p className="mt-5 flex items-center gap-2 text-xs text-fg-muted"><CircleCheck className="h-4 w-4 text-emerald-600" /> Quality checked · Secure checkout · Live stock</p>
        </div>
      </div>

      {/* sticky add-to-bag bar once the main button scrolls away */}
      <AnimatePresence>
        {showSticky && !soldOut && (
          <motion.div initial={{ y: 120 }} animate={{ y: 0 }} exit={{ y: 120 }} transition={{ type: "spring", damping: 30, stiffness: 300 }} className="glass glass-strong fixed inset-x-3 bottom-[max(1rem,env(safe-area-inset-bottom))] z-30 mx-auto flex max-w-xl items-center gap-3 rounded-2xl p-2 pl-3 lg:left-auto lg:right-6 lg:mx-0 lg:w-[440px]">
            <div className="h-12 w-10 shrink-0 overflow-hidden rounded-lg"><ProductVisual image={p.images[0]} type={p.garment_type} color={color?.hex ?? "#ddd"} alt="" sizes="40px" /></div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold">{p.name}</p>
              <p className="text-xs text-fg-muted">{isInstall ? "Installation" : size ? `${hair ? "Length" : "Size"} ${sizeLabel(p.category, size)}` : `Choose a ${sizeWord}`} · {money(p.price)}</p>
            </div>
            <button onClick={(e) => (size ? addToBag(e.currentTarget) : buyBox.current?.scrollIntoView({ behavior: "smooth", block: "center" }))} className={cn("btn-ember h-11 px-4", added && "!bg-none !bg-emerald-500")}>
              {added ? <Check className="h-4 w-4" /> : <ShoppingBag className="h-4 w-4" />} {size ? (isInstall ? "Book" : "Add") : `Select ${sizeWord}`}
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {fitOpen && (
          <>
            <motion.div className="fixed inset-0 z-[70] bg-black/50 backdrop-blur-sm" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setFitOpen(false)} />
            <DialogLayer className="z-[71]">
            <motion.div role="dialog" aria-modal="true" aria-label="Check the fit" {...dialogMotion} className="w-full max-w-6xl overflow-y-auto overscroll-contain rounded-[1.75rem] border border-line bg-canvas p-4 shadow-pop md:rounded-[2rem] md:p-6">
              <div className="mb-4 flex items-center justify-between">
                <div>
                  <p className="font-display text-2xl font-bold">Check the fit</p>
                  <p className="text-sm text-fg-muted">{p.name} · {color?.name}</p>
                </div>
                <button onClick={() => setFitOpen(false)} className="btn-primary h-10 px-4">Done</button>
              </div>
              <TryOnStudio compact gender={p.gender} looks={[{ type: p.garment_type, color: color?.hex ?? "#888", size, fit: p.fit }]} sizes={p.sizes.filter((s) => p.in_stock[s])} onSizeChange={setSize} />
              <div className="mt-4 flex justify-end">
                <button onClick={() => { addToBag(); if (size) setFitOpen(false); }} disabled={!canAdd} className="btn-ember">
                  <ShoppingBag className="h-4 w-4" /> {size ? `Add size ${size} to bag` : "Choose a size"}
                </button>
              </div>
            </motion.div>
            </DialogLayer>
          </>
        )}
      </AnimatePresence>

      {data.related.length > 0 && (
        <section className="mt-24">
          <h2 className="font-display text-3xl font-bold">You may also like</h2>
          <div className="mt-6 grid grid-cols-2 gap-x-4 gap-y-8 lg:grid-cols-4">
            {data.related.map((r, i) => <ProductCard key={r.id} p={r} index={i} />)}
          </div>
        </section>
      )}
      <RecentlyViewed className="mt-20" exclude={p.slug} />
      <ShareSheet p={p} open={shareOpen} onClose={() => setShareOpen(false)} />
    </div>
  );
}
