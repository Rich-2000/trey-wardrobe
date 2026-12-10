"use client";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowUpRight, BadgePercent, Clock, CornerDownLeft, Heart, Ruler, Search, Shirt, Star, Tag, Truck, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { CATEGORY_LABEL, cn, money } from "@/lib/format";
import { useDebounced, useProducts, useScrollLock, useVisualViewport } from "@/lib/hooks";
import { ProductVisual } from "./ProductVisual";

export const SEARCH_EVENT = "trey:search";
export const openSearch = () => window.dispatchEvent(new Event(SEARCH_EVENT));
const RECENT_KEY = "trey-recent-searches";

type Row = { id: string; label: string; hint: string; href: string; icon?: React.ElementType; product?: any };

const QUICK: Row[] = [
  { id: "g-women", label: "Women", hint: "Shop for", href: "/shop?gender=women", icon: Shirt },
  { id: "g-men", label: "Men", hint: "Shop for", href: "/shop?gender=men", icon: Shirt },
  { id: "g-unisex", label: "Unisex", hint: "Shop for", href: "/shop?gender=unisex", icon: Shirt },
  { id: "new", label: "New arrivals", hint: "Discover", href: "/shop?sort=newest", icon: Tag },
  { id: "sale", label: "Sale", hint: "Discover", href: "/shop?sale=true", icon: BadgePercent },
  { id: "picks", label: "Trey’s picks", hint: "Discover", href: "/shop?featured=true", icon: Star },
  { id: "fit", label: "Fit finder", hint: "Find your size", href: "/fit-finder", icon: Ruler },
  { id: "saved", label: "Saved items", hint: "Wishlist", href: "/wishlist", icon: Heart },
  { id: "track", label: "Track an order", hint: "Help", href: "/track", icon: Truck },
  ...Object.entries(CATEGORY_LABEL).map(([k, v]) => ({ id: `c-${k}`, label: v, hint: "Category", href: `/shop?category=${k}`, icon: Shirt })),
];

/** ⌘K / Ctrl K / "/" search palette with live product results and keyboard navigation. */
export function CommandPalette() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [i, setI] = useState(0);
  const [recent, setRecent] = useState<string[]>([]);
  const dq = useDebounced(q.trim().slice(0, 60), 180);
  const listRef = useRef<HTMLDivElement>(null);
  const { data, loading } = useProducts(dq ? { q: dq, limit: 6 } : { featured: true, limit: 4 });

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const typing = /^(INPUT|TEXTAREA|SELECT)$/.test((e.target as HTMLElement)?.tagName ?? "");
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") { e.preventDefault(); setOpen((o) => !o); }
      else if (e.key === "/" && !typing) { e.preventDefault(); setOpen(true); }
    };
    const onOpen = () => setOpen(true);
    window.addEventListener("keydown", onKey);
    window.addEventListener(SEARCH_EVENT, onOpen);
    return () => { window.removeEventListener("keydown", onKey); window.removeEventListener(SEARCH_EVENT, onOpen); };
  }, []);
  useEffect(() => {
    if (!open) { setQ(""); setI(0); return; }
    try { setRecent(JSON.parse(localStorage.getItem(RECENT_KEY) || "[]").slice(0, 5)); } catch {}
    toast.dismiss("announcement");
  }, [open]);
  useScrollLock(open);
  const vv = useVisualViewport(open);

  const rows: Row[] = useMemo(() => {
    const t = dq.toLowerCase();
    const products: Row[] = (data?.items ?? []).map((p) => ({ id: `p-${p.id}`, label: p.name, hint: `${money(p.price)} · ${CATEGORY_LABEL[p.category]}`, href: `/product/${p.slug}`, product: p }));
    const links = t ? QUICK.filter((x) => `${x.label} ${x.hint}`.toLowerCase().includes(t)).slice(0, 5) : QUICK.slice(0, 7);
    const all: Row[] = t ? [...products, ...links] : [...links, ...products];
    if (t) all.push({ id: "all", label: `See all results for “${dq}”`, hint: "Search", href: `/shop?q=${encodeURIComponent(dq)}`, icon: Search });
    return all;
  }, [data, dq]);
  useEffect(() => setI(0), [dq]);
  useEffect(() => { listRef.current?.querySelector(`[data-idx="${i}"]`)?.scrollIntoView({ block: "nearest" }); }, [i]);

  const go = (r?: Row) => {
    if (!r) return;
    if (dq) {
      const next = [dq, ...recent.filter((x) => x !== dq)].slice(0, 5);
      try { localStorage.setItem(RECENT_KEY, JSON.stringify(next)); } catch {}
    }
    setOpen(false);
    router.push(r.href);
  };

  const productRows = rows.filter((r) => r.product);
  const linkRows = rows.filter((r) => !r.product);
  const idx = (r: Row) => rows.indexOf(r);

  const Item = ({ r }: { r: Row }) => {
    const n = idx(r);
    const Icon = r.icon ?? ArrowUpRight;
    return (
      <button
        role="option"
        aria-selected={n === i}
        data-idx={n}
        onMouseMove={() => setI(n)}
        onClick={() => go(r)}
        className={cn("flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition-colors active:bg-surface-2 sm:py-2", n === i && "bg-surface-2")}
      >
        {r.product ? (
          <span className="h-11 w-9 shrink-0 overflow-hidden rounded-lg">
            <ProductVisual image={r.product.images[0]} type={r.product.garment_type} color={r.product.colors[0]?.hex ?? "#ddd"} alt="" />
          </span>
        ) : (
          <span className={cn("grid h-8 w-8 shrink-0 place-items-center rounded-lg", n === i ? "bg-ember/10 text-ember" : "bg-surface-2 text-fg-muted")}>
            <Icon className="h-4 w-4" />
          </span>
        )}
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-medium">{r.label}</span>
          <span className="block truncate text-xs text-fg-muted">{r.hint}</span>
        </span>
        {n === i && <CornerDownLeft className="h-3.5 w-3.5 text-fg-subtle" />}
      </button>
    );
  };

  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.div className="fixed inset-0 z-[95] bg-black/45 backdrop-blur-[3px]" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setOpen(false)} />
          {/* Centring wrapper. It follows the visible viewport, so on phones the modal sits in the
              middle of the space above the keyboard. Centring is done with flexbox, not a CSS
              transform, because Framer Motion's own transform would override a translate. */}
          <div
            className="pointer-events-none fixed inset-x-0 top-0 z-[96] flex h-[100dvh] items-center justify-center px-3 py-4 sm:items-start sm:px-6 sm:pt-[12vh]"
            style={vv ? { top: vv.top, height: vv.height } : undefined}
          >
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label="Search the store"
            initial={{ opacity: 0, y: 10, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.97 }}
            transition={{ type: "spring", damping: 32, stiffness: 420, mass: 0.7 }}
            onKeyDown={(e) => {
              if (e.key === "ArrowDown") { e.preventDefault(); setI((x) => Math.min(rows.length - 1, x + 1)); }
              else if (e.key === "ArrowUp") { e.preventDefault(); setI((x) => Math.max(0, x - 1)); }
              else if (e.key === "Enter") { e.preventDefault(); go(rows[i]); }
              else if (e.key === "Escape") setOpen(false);
            }}
            /* phones: a fixed height so the modal stays centred and doesn't jump while results load;
               larger screens: grows with its content up to a cap */
            className="pointer-events-auto flex h-[min(34rem,100%)] w-full max-w-[26rem] flex-col overflow-hidden rounded-[1.6rem] border border-line bg-surface shadow-pop sm:h-auto sm:max-h-[min(40rem,76vh)] sm:max-w-xl sm:rounded-3xl"
          >
            <div className="flex items-center gap-3 border-b border-line px-4">
              <Search className="h-4 w-4 shrink-0 text-fg-subtle" />
              <input
                autoFocus
                value={q}
                onChange={(e) => setQ(e.target.value)}
                maxLength={60}
                placeholder="Search dresses, hoodies, sizes…"
                aria-label="Search"
                enterKeyHint="search"
                className="h-14 min-w-0 flex-1 bg-transparent text-[15px] text-fg outline-none placeholder:text-fg-subtle"
              />
              {loading && dq && <span className="h-4 w-4 animate-spin rounded-full border-2 border-ember/30 border-t-ember" />}
              <button onClick={() => setOpen(false)} className="icon-btn h-8 w-8" aria-label="Close search">
                <X className="h-4 w-4" />
              </button>
            </div>

            {!dq && recent.length > 0 && (
              <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto border-b border-line px-4 py-2.5">
                <Clock className="h-3.5 w-3.5 shrink-0 text-fg-subtle" />
                {recent.map((r) => (
                  <button key={r} onClick={() => setQ(r)} className="shrink-0 whitespace-nowrap rounded-full bg-surface-2 px-3 py-1.5 text-xs font-medium text-fg-muted transition hover:text-fg active:scale-95">
                    {r}
                  </button>
                ))}
              </div>
            )}

            <div ref={listRef} role="listbox" className="scroll-thin min-h-0 flex-1 overflow-y-auto overscroll-contain p-2">
              {dq && !loading && productRows.length === 0 && linkRows.length <= 1 && (
                <p className="px-3 py-10 text-center text-sm text-fg-muted">No pieces match “{dq}”. Try “dress”, “hoodie” or “linen”.</p>
              )}
              {(dq ? [["Products", productRows], ["Jump to", linkRows]] : [["Jump to", linkRows], ["Trey’s picks", productRows]]).map(([title, list]) =>
                (list as Row[]).length ? (
                  <div key={title as string} className="mb-1">
                    <p className="px-3 pb-1 pt-2 text-[10.5px] font-semibold uppercase tracking-[.08em] text-fg-subtle">{title as string}</p>
                    {(list as Row[]).map((r) => <Item key={r.id} r={r} />)}
                  </div>
                ) : null
              )}
            </div>
            <div className="hidden items-center gap-4 border-t border-line px-4 py-2.5 text-[11px] text-fg-subtle sm:flex">
              <span className="flex items-center gap-1"><kbd className="kbd">↑</kbd><kbd className="kbd">↓</kbd> navigate</span>
              <span className="flex items-center gap-1"><kbd className="kbd">Enter</kbd> open</span>
              <span className="flex items-center gap-1"><kbd className="kbd">Esc</kbd> close</span>
              <span className="ml-auto flex items-center gap-1"><kbd className="kbd">Ctrl</kbd><kbd className="kbd">K</kbd> anywhere</span>
            </div>
          </motion.div>
          </div>
        </>
      )}
    </AnimatePresence>
  );
}
