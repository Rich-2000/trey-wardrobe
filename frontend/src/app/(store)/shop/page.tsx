"use client";
import { AnimatePresence, motion } from "framer-motion";
import { ChevronDown, SlidersHorizontal, WifiOff, X } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { ProductCard, ProductSkeleton } from "@/components/store/ProductCard";
import { CATEGORY_LABEL, cn, isHair } from "@/lib/format";
import { useProducts, useScrollLock } from "@/lib/hooks";
import { SheetHandle, useSheetDrag } from "@/components/ui/sheet";

const SORTS = [
  ["newest", "Newest"],
  ["price_asc", "Price: low to high"],
  ["price_desc", "Price: high to low"],
  ["name", "A–Z"],
];
const PRICES: [string, number | undefined, number | undefined][] = [
  ["Any price", undefined, undefined],
  ["Under GH₵200", undefined, 200],
  ["GH₵200 – 500", 200, 500],
  ["GH₵500 – 1,500", 500, 1500],
  ["GH₵1,500+", 1500, undefined],
];

function ShopInner() {
  const params = useSearchParams();
  const router = useRouter();
  const path = usePathname();
  const [panel, setPanel] = useState(false);
  const sheet = useSheetDrag(() => setPanel(false));
  useScrollLock(panel);

  const category = params.get("category") ?? "";
  const gender = params.get("gender") ?? "";
  const q = params.get("q") ?? "";
  const sort = params.get("sort") ?? "newest";
  const featured = params.get("featured") === "true" ? true : undefined;
  const minP = params.get("min") ? Number(params.get("min")) : undefined;
  const maxP = params.get("max") ? Number(params.get("max")) : undefined;
  const sale = params.get("sale") === "true" ? true : undefined;
  const [limit, setLimit] = useState(12);
  useEffect(() => setLimit(12), [category, gender, q, sort, featured, minP, maxP, sale]);

  const { data, loading } = useProducts({ category, gender, q, sort, featured, sale, min_price: minP, max_price: maxP, limit });
  const [first, setFirst] = useState(true);
  useEffect(() => { if (data) setFirst(false); }, [data]);

  const setParam = (patch: Record<string, string | undefined>) => {
    const next = new URLSearchParams(params.toString());
    Object.entries(patch).forEach(([k, v]) => (v ? next.set(k, v) : next.delete(k)));
    router.push(`${path}?${next.toString()}`, { scroll: false });
  };

  const title = q ? `“${q}”` : sale ? "Sale" : category ? CATEGORY_LABEL[category] ?? "Shop" : gender ? `${gender[0].toUpperCase()}${gender.slice(1)}` : featured ? "Trey’s picks" : "Shop all";
  const chips: [string, string, Record<string, undefined>][] = [
    ...(q ? [[`“${q}”`, "q", { q: undefined }] as [string, string, Record<string, undefined>]] : []),
    ...(gender ? [[gender[0].toUpperCase() + gender.slice(1), "gender", { gender: undefined }] as [string, string, Record<string, undefined>]] : []),
    ...(category ? [[CATEGORY_LABEL[category] ?? category, "category", { category: undefined }] as [string, string, Record<string, undefined>]] : []),
    ...(sale ? [["On sale", "sale", { sale: undefined }] as [string, string, Record<string, undefined>]] : []),
    ...(featured ? [["Trey’s picks", "featured", { featured: undefined }] as [string, string, Record<string, undefined>]] : []),
    ...(minP !== undefined || maxP !== undefined ? [[PRICES.find(([, a, b]) => a === minP && b === maxP)?.[0] ?? "Price", "price", { min: undefined, max: undefined }] as [string, string, Record<string, undefined>]] : []),
  ];

  const Filters = (
    <div className="space-y-7">
      <div>
        <p className="label">Category</p>
        <div className="flex flex-wrap gap-2 lg:flex-col lg:items-stretch">
          <button onClick={() => setParam({ category: undefined })} className={cn("rounded-xl px-3 py-2 text-left text-sm font-medium transition hover:bg-surface", !category && "bg-surface text-ember shadow-sm")}>
            All categories
          </button>
          {Object.entries(CATEGORY_LABEL).map(([k, v]) => (
            <button key={k} onClick={() => setParam({ category: k })} className={cn("rounded-xl px-3 py-2 text-left text-sm font-medium transition hover:bg-surface", category === k && "bg-surface text-ember shadow-sm")}>
              {v}
            </button>
          ))}
        </div>
      </div>
      <div>
        <p className="label">Offers</p>
        <button onClick={() => setParam({ sale: sale ? undefined : "true" })} className={cn("pill h-9", sale && "pill-active")}>On sale</button>
      </div>
      <div>
        <p className="label">Price</p>
        <div className="flex flex-wrap gap-2">
          {PRICES.map(([l, mn, mx]) => (
            <button key={l} onClick={() => setParam({ min: mn?.toString(), max: mx?.toString() })} className={cn("pill h-9", minP === mn && maxP === mx && "pill-active")}>
              {l}
            </button>
          ))}
        </div>
      </div>
    </div>
  );

  return (
    <div className="container pt-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm text-fg-muted tabular-nums">{first && loading ? "Loading…" : `${data?.total ?? 0} pieces`}</p>
          <h1 className="font-display text-4xl font-bold tracking-tight md:text-5xl">{title}</h1>
        </div>
        <div className="flex items-center gap-2">
          <button onClick={() => setPanel(true)} className="pill lg:hidden">
            <SlidersHorizontal className="h-4 w-4" /> Filters
          </button>
          <span className="relative">
          <select value={sort} onChange={(e) => setParam({ sort: e.target.value })} className="pill cursor-pointer appearance-none pr-9" aria-label="Sort products">
            {SORTS.map(([v, l]) => (
              <option key={v} value={v}>
                {l}
              </option>
            ))}
          </select>
          <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-fg-subtle" />
          </span>
        </div>
      </div>
            <div className="bleed-x sticky top-[76px] z-20 mt-5 flex flex-col gap-3 bg-canvas/80 py-3 backdrop-blur-xl md:top-[92px] md:flex-row md:items-center lg:!mx-0 lg:rounded-2xl lg:!px-0 lg:py-2 lg:bg-transparent lg:backdrop-blur-none">
        <div role="radiogroup" aria-label="Shop for" className={cn("seg self-start", isHair(category) && "hidden")}>
          {[["", "Everyone"], ["women", "Women"], ["men", "Men"], ["unisex", "Unisex"]].map(([g, l]) => (
            <button key={g || "all"} role="radio" aria-checked={gender === g} onClick={() => setParam({ gender: g || undefined })} className="relative">
              {gender === g && <motion.span layoutId="seg-gender" className="absolute inset-0 -z-10 rounded-xl bg-surface shadow-card" transition={{ type: "spring", stiffness: 420, damping: 34 }} />}
              {l}
            </button>
          ))}
        </div>
        <div className="mp-strip bleed-x flex gap-2 overflow-x-auto lg:hidden">
          <button onClick={() => setParam({ category: undefined })} className={cn("pill h-9 shrink-0", !category && "pill-active")}>All</button>
          {Object.entries(CATEGORY_LABEL).map(([k, v]) => (
            <button key={k} onClick={() => setParam({ category: k })} className={cn("pill h-9 shrink-0", category === k && "pill-active")}>{v}</button>
          ))}
        </div>
      </div>
      <AnimatePresence initial={false}>
        {chips.length > 0 && (
          <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }} className="mt-3 flex flex-wrap items-center gap-2">
            {chips.map(([label, k, patch]) => (
              <motion.button layout key={k} initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} onClick={() => setParam(patch)} className="inline-flex h-8 items-center gap-1.5 rounded-full bg-inverse pl-3 pr-2 text-xs font-semibold text-inverse-fg transition hover:opacity-85">
                {label} <X className="h-3.5 w-3.5" />
              </motion.button>
            ))}
            <button onClick={() => router.push("/shop")} className="text-xs font-semibold text-fg-muted underline-offset-2 hover:text-fg hover:underline">Clear all</button>
          </motion.div>
        )}
      </AnimatePresence>
      {data?.offline && (
        <p className="mt-4 flex items-center gap-2 rounded-2xl bg-amber-100 px-4 py-2.5 text-sm text-amber-900">
          <WifiOff className="h-4 w-4" /> Showing our saved collection while we reconnect to the store.
        </p>
      )}

      <div className="mt-8 grid gap-8 lg:grid-cols-[220px_1fr] xl:gap-12">
        <aside className="hidden lg:block">
          <div className="sticky top-44">{Filters}</div>
        </aside>
        <div>
          <div className="grid grid-cols-2 gap-x-3 gap-y-8 sm:gap-x-5 md:grid-cols-3 2xl:grid-cols-4">
            {first && loading ? Array.from({ length: 9 }).map((_, i) => <ProductSkeleton key={i} />) : data?.items.map((p, i) => <ProductCard key={p.id} p={p} index={i} />)}
          </div>
          {!loading && data && data.items.length === 0 && (
            <div className="rounded-3xl bg-surface p-12 text-center">
              <p className="font-display text-2xl font-bold">Nothing here yet</p>
              <p className="mt-2 text-ink-500">Try another category or clear your filters.</p>
              <button onClick={() => router.push("/shop")} className="btn-primary mt-6">
                Clear filters
              </button>
            </div>
          )}
          {data && data.total > 0 && (
            <div className="mx-auto mt-12 flex max-w-xs flex-col items-center gap-3">
              <p className="text-xs text-fg-muted tabular-nums">Showing {data.items.length} of {data.total}</p>
              <div className="h-1 w-full overflow-hidden rounded-full bg-surface-2">
                <motion.div className="h-full rounded-full bg-fg" initial={false} animate={{ width: `${(data.items.length / data.total) * 100}%` }} transition={{ type: "spring", stiffness: 140, damping: 22 }} />
              </div>
              {data.items.length < data.total && (
                <button onClick={() => setLimit((l) => Math.min(60, l + 12))} disabled={loading} className="btn-ghost mt-1 w-full">
                  {loading ? <span className="h-4 w-4 animate-spin rounded-full border-2 border-fg/20 border-t-fg" /> : "Load more"}
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      <AnimatePresence>
        {panel && (
          <>
            <motion.div className="fixed inset-0 z-50 bg-ink/40 backdrop-blur-sm" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setPanel(false)} />
            <motion.div role="dialog" aria-modal="true" aria-label="Filters" {...sheet.motionProps} initial={{ y: "100%" }} animate={{ y: 0 }} exit={{ y: "100%" }} transition={{ type: "spring", damping: 30, stiffness: 300 }} className="fixed inset-x-0 bottom-0 z-50 mx-auto flex max-h-[88dvh] max-w-2xl flex-col rounded-t-[2rem] border-t border-line bg-bone shadow-pop sm:inset-x-4 sm:rounded-b-none">
              <SheetHandle {...sheet.handleProps} className="!flex shrink-0 pt-1" />
              <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-2 sm:px-6">
              <div className="mb-5 flex items-center justify-between">
                <p className="font-display text-xl font-bold">Filters</p>
                <button onClick={() => setPanel(false)} className="grid h-10 w-10 place-items-center rounded-full bg-surface" aria-label="Close filters">
                  <X className="h-5 w-5" />
                </button>
              </div>
              {Filters}
              </div>
              <div className="shrink-0 border-t border-line px-5 pt-3 safe-bottom sm:px-6">
                <button onClick={() => setPanel(false)} className="btn-primary w-full">
                  Show {data?.total ?? 0} pieces
                </button>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </div>
  );
}

export default function ShopPage() {
  return (
    <Suspense fallback={<div className="container pt-10"><div className="skeleton h-12 w-64" /></div>}>
      <ShopInner />
    </Suspense>
  );
}
