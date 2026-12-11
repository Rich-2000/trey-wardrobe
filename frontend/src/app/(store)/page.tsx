"use client";
import Link from "next/link";
import { AnimatePresence, motion, useScroll, useTransform } from "framer-motion";
import { ArrowRight, ArrowUpRight, BadgePercent, Gem, PackageCheck, Ruler, Smartphone } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { ProductCard, ProductSkeleton } from "@/components/store/ProductCard";
import { Photo } from "@/components/store/ProductVisual";
import { RecentlyViewed } from "@/components/store/RecentlyViewed";
import media from "@/lib/media.json";
import { cn } from "@/lib/format";
import { useProducts } from "@/lib/hooks";

const ease = [0.22, 1, 0.36, 1] as const;

// Home-page photos follow Trey's own catalogue. The bundled photos below are only stand-ins,
// shown until he has uploaded his own products, so nothing is ever empty and nothing keeps
// showing demo items he has deleted:
//  - hero background: his newest product photos once he has HERO_MIN_OWN or more
//  - "Casual & effortless" card: his newest women's (or unisex) product
//  - About photo: his newest product that isn't already on the card
const HERO_MIN_OWN = 4;
const HERO_COLUMNS = [
  ["/products/satin-cowl-neck-mermaid-gown.webp", "/products/body-wave-lace-frontal-wig.webp", "/products/draped-off-shoulder-mermaid-gown.webp"],
  ["/products/one-shoulder-ruched-slit-maxi.webp", "/products/tweed-print-bodycon-dress.webp", "/products/greek-key-border-kaftan-dress.webp"],
  ["/products/denim-jacquard-shirt-shorts-set.webp", "/products/camel-wool-blend-shacket.webp", "/products/rhinestone-bow-strapless-maxi.webp"],
  ["/products/off-shoulder-ruffle-midi-dress.webp", "/products/ombre-brown-bob-lace-wig.webp", "/products/rhinestone-ruffle-sleeve-midi-dress.webp"],
];

/** Deals photos into 4 columns, round-robin, so each column cross-fades through its own set. */
function toColumns(photos: string[]): string[][] {
  const cols: string[][] = [[], [], [], []];
  photos.forEach((src, i) => cols[i % 4].push(src));
  return cols;
}

type OwnPhoto = { src: string; alt: string; gender: string };

/** Trey's own (non-demo) products with a photo, newest first. One request for the whole page. */
function useOwnPhotos(): OwnPhoto[] {
  const { data } = useProducts({ sort: "newest", limit: 24 });
  const seen = new Set<string>();
  return (data?.items ?? [])
    .filter((p) => !p.is_fallback && p.images[0] && !seen.has(p.images[0]) && seen.add(p.images[0]))
    .map((p) => ({ src: p.images[0], alt: p.name, gender: p.gender }));
}

function homePhotos(own: OwnPhoto[]) {
  const card = own.find((p) => p.gender === "women" || p.gender === "unisex");
  const about = own.find((p) => p.src !== card?.src);
  return {
    columns: own.length >= HERO_MIN_OWN ? toColumns(own.map((p) => p.src)) : HERO_COLUMNS,
    card: card ?? { src: media.hero_women, alt: "Woman in a summer dress" },
    about: about ?? { src: media.about, alt: "Woman in a strapless black maxi dress" },
  };
}

function HeroColumn({ list, delay }: { list: string[]; delay: number }) {
  const [n, setI] = useState(0);
  const i = n % list.length; // the list can change when Trey's own photos arrive
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let t: ReturnType<typeof setInterval> | undefined;
    const s = setTimeout(() => { t = setInterval(() => setI((n) => (n + 1) % list.length), 6000); }, delay);
    return () => { clearTimeout(s); if (t) clearInterval(t); };
  }, [list.length, delay]);
  return (
    <div className="relative h-full overflow-hidden">
      <AnimatePresence initial={false}>
        <motion.div key={list[i]} className="absolute inset-0" initial={{ opacity: 0, scale: 1.06 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }} transition={{ duration: 1.4, ease }}>
          <Photo src={list[i]} alt="" className="h-full w-full [&_img]:object-top" sizes="(min-width:768px) 25vw, 50vw" priority={i === 0} />
        </motion.div>
      </AnimatePresence>
    </div>
  );
}

function HeroBackdrop({ columns }: { columns: string[][] }) {
  return (
    <div className="grid h-full grid-cols-2 gap-[3px] bg-black md:grid-cols-4" aria-hidden>
      {columns.map((list, i) => (
        <div key={i} className={cn("h-full", i > 1 && "hidden md:block")}>
          <HeroColumn list={list} delay={i * 1500} />
        </div>
      ))}
    </div>
  );
}

function Hero({ columns, card }: { columns: string[][]; card: { src: string; alt: string } }) {
  const ref = useRef<HTMLDivElement>(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start start", "end start"] });
  const y = useTransform(scrollYProgress, [0, 1], [0, 60]);
  const scale = useTransform(scrollYProgress, [0, 1], [1.02, 1.1]);
  return (
    <section ref={ref} className="container pt-2 md:pt-7 lg:pt-8" /* header → hero gap, matched to the BeaconOS overview: ~20px on phones, 28–32px from tablets up */>
      <div className="relative isolate overflow-hidden rounded-[2rem] bg-deep text-white">
        <motion.div style={{ scale }} className="absolute inset-0 -z-10">
          <HeroBackdrop columns={columns} />
        </motion.div>
        <div className="absolute inset-0 -z-10 bg-gradient-to-r from-black/85 via-black/55 to-black/10" />
        <div className="absolute inset-0 -z-10 bg-gradient-to-t from-black/50 via-transparent to-transparent" />
        <div className="grid min-h-[520px] items-center gap-8 px-6 py-14 md:min-h-[600px] md:grid-cols-[1.2fr_1fr] md:px-14">
          <div className="max-w-xl">
            <motion.h1 initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.8, delay: 0.08, ease }} className="font-display text-5xl font-bold leading-[0.95] tracking-[-0.04em] text-balance sm:text-6xl md:text-7xl">
              Redefine your everyday style
            </motion.h1>
            <motion.p initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.8, delay: 0.16, ease }} className="mt-5 max-w-md text-base text-white/80 md:text-lg">
              Timeless pieces and quality wigs for comfort, confidence and effortless elegance. Delivered across Ghana.
            </motion.p>
            <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.8, delay: 0.24, ease }} className="mt-8 flex flex-wrap gap-3">
              <Link href="/shop?sort=newest" className="btn group bg-white text-ink-900 hover:shadow-lift">
                Shop new in
                <span className="grid h-6 w-6 place-items-center rounded-full bg-ember text-white transition-transform group-hover:translate-x-0.5">
                  <ArrowRight className="h-3.5 w-3.5" />
                </span>
              </Link>
              <Link href="/shop?category=wigs" className="btn glass-dark hover:bg-white/20">Shop wigs</Link>
            </motion.div>
          </div>
          <motion.div style={{ y }} initial={{ opacity: 0, x: 30 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.9, delay: 0.3, ease }} className="hidden justify-self-end md:block">
            <Link href="/shop?gender=women" className="group block w-64 rounded-[1.6rem] bg-white/90 p-3 text-ink-900 shadow-2xl backdrop-blur-xl transition hover:-translate-y-1">
              <p className="px-1 pb-2 text-center text-xs font-semibold">Casual & effortless</p>
              <div className="aspect-[4/5] overflow-hidden rounded-2xl">
                <Photo key={card.src} src={card.src} alt={card.alt} className="h-full w-full transition-transform duration-[1200ms] ease-sv group-hover:scale-105" sizes="256px" />
              </div>
              <p className="mt-2.5 px-1 text-[11px] leading-snug text-black/60">Breathable fabrics and easy shapes for every day in the city.</p>
              <span className="mt-2 flex items-center justify-between px-1 text-xs font-semibold">Shop women <ArrowUpRight className="h-3.5 w-3.5 transition group-hover:rotate-45" /></span>
            </Link>
          </motion.div>
        </div>
      </div>
    </section>
  );
}

function Picks() {
  const [tab, setTab] = useState<"" | "women" | "men" | "wigs">("");
  const { data, loading } = useProducts(tab === "wigs" ? { category: "wigs", limit: 8 } : { featured: true, gender: tab || undefined, limit: 8 });
  return (
    <section className="container mt-20">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <span className="rounded-full border border-line px-3 py-1 text-xs font-semibold">Trey’s picks</span>
          <h2 className="mt-4 font-display text-4xl font-bold tracking-tight md:text-5xl">Wear it on repeat</h2>
        </div>
        <div role="radiogroup" aria-label="Filter picks" className="seg">
          {([["", "All"], ["women", "Women"], ["men", "Men"], ["wigs", "Wigs"]] as const).map(([v, l]) => (
            <button key={v || "all"} role="radio" aria-checked={tab === v} onClick={() => setTab(v)}>
              {tab === v && <motion.span layoutId="picks-seg" className="absolute inset-0 -z-10 rounded-xl bg-surface shadow-card" transition={{ type: "spring", stiffness: 420, damping: 34 }} />}
              {l}
            </button>
          ))}
        </div>
      </div>
      <motion.div layout className="mt-8 grid grid-cols-2 gap-x-3 gap-y-8 sm:gap-x-5 md:grid-cols-3 lg:grid-cols-4">
        {loading ? Array.from({ length: 8 }).map((_, i) => <ProductSkeleton key={i} />) : data?.items.map((p, i) => <ProductCard key={p.id} p={p} index={i} />)}
      </motion.div>
      <div className="mt-10 flex justify-center">
        <Link href={tab === "wigs" ? "/shop?category=wigs" : "/shop"} className="btn-ghost">{tab === "wigs" ? "View all wigs" : "View everything"} <ArrowRight className="h-4 w-4" /></Link>
      </div>
    </section>
  );
}

export default function Home() {
  const photos = homePhotos(useOwnPhotos());
  return (
    <>
      <Hero columns={photos.columns} card={photos.card} />

      <Picks />

      <section className="container mt-20">
        <div className="relative overflow-hidden rounded-[2rem] bg-deep px-6 py-12 text-white md:px-14">
          <div className="absolute -right-20 -top-24 h-80 w-80 rounded-full bg-ember/45 blur-3xl" />
          <div className="relative flex flex-col items-start justify-between gap-6 md:flex-row md:items-center">
            <div>
              <p className="inline-flex items-center gap-2 text-sm font-semibold text-amber-300"><BadgePercent className="h-4 w-4" /> Limited-time prices</p>
              <h2 className="mt-2 font-display text-4xl font-bold tracking-tight md:text-5xl">The sale edit</h2>
              <p className="mt-2 max-w-md text-white/70">Selected dresses, wigs and essentials at reduced prices, while stock lasts.</p>
            </div>
            <Link href="/shop?sale=true" className="btn bg-white text-ink-900 hover:shadow-lift">Shop the sale <ArrowRight className="h-4 w-4" /></Link>
          </div>
        </div>
      </section>

      <section className="container mt-20 grid items-center gap-10 md:grid-cols-2">
        <div className="relative aspect-[4/5] overflow-hidden rounded-[2rem] md:aspect-[5/6]">
          <Photo key={photos.about.src} src={photos.about.src} alt={photos.about.alt} className="h-full w-full [&_img]:object-top" sizes="(min-width:768px) 50vw, 100vw" />
          <div className="glass absolute bottom-4 left-4 flex items-center gap-3 rounded-2xl p-3 pr-4">
            <span className="grid h-10 w-10 place-items-center rounded-xl bg-ember text-white"><Ruler className="h-5 w-5" /></span>
            <span><span className="block text-sm font-semibold">Your size, sorted</span><span className="block text-xs text-fg-muted">Recommended on every product</span></span>
          </div>
        </div>
        <div>
          <span className="rounded-full border border-line px-3 py-1 text-xs font-semibold">Who we are</span>
          <h2 className="mt-5 font-display text-4xl font-bold leading-[1.05] tracking-tight md:text-5xl">
            A contemporary label <span className="text-fg-subtle">built on</span> comfort <span className="text-fg-subtle">and</span> confidence.
          </h2>
          <p className="mt-5 max-w-lg text-fg-muted">Trey Wardrobe curates versatile menswear, womenswear, unisex pieces and wigs, with installation in Accra: checked for quality, fairly priced and delivered fast across Ghana.</p>
          <div className="mt-8 grid gap-3 sm:grid-cols-2">
            {[
              [Gem, "Quality you can feel", "Every piece inspected before it ships."],
              [Ruler, "Fit-first shopping", "Save your measurements once; we suggest your size."],
              [Smartphone, "Easy checkout", "Order instantly, then pay by mobile money or bank transfer."],
              [PackageCheck, "Live order tracking", "Follow your order from paid to delivered."],
            ].map(([Icon, t, d]) => {
              const I = Icon as typeof Gem;
              return (
                <div key={t as string} className="rounded-3xl border border-line bg-surface p-5 shadow-card transition duration-300 ease-sv hover:-translate-y-0.5 hover:shadow-pop">
                  <I className="h-5 w-5 text-ember" />
                  <p className="mt-3 font-semibold">{t as string}</p>
                  <p className="mt-1 text-sm text-fg-muted">{d as string}</p>
                </div>
              );
            })}
          </div>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link href="/fit-finder" className="btn-primary">Find my size <ArrowRight className="h-4 w-4" /></Link>
            <Link href="/about" className="btn-ghost">Our story</Link>
          </div>
        </div>
      </section>

      <RecentlyViewed className="container mt-20" />

      <section className="container mt-20 overflow-hidden">
        <p className={cn("select-none whitespace-nowrap text-center font-display text-[13.5vw] font-bold leading-none tracking-[-0.06em] text-fg 3xl:text-[230px]")}>
          trey<span className="text-ember">.</span> wardrobe
        </p>
      </section>
    </>
  );
}