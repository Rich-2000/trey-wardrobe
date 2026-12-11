"use client";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowRight, ChevronDown, Heart, Home, Menu, Monitor, Moon, Package, Ruler, Search, ShoppingBag, Sparkles, Store, Sun, X } from "lucide-react";
import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import { Logo } from "@/components/ui/Logo";
import { Bump, TopProgress } from "@/components/ui/motion";
import { ThemeToggle, useTheme } from "@/components/ui/theme";
import { CATEGORY_LABEL, cn } from "@/lib/format";
import { cartCount, useCart, useWishlist } from "@/lib/store";
import { openSearch } from "./CommandPalette";

type MenuItem = { href: string; label: string };
type NavEntry = { id: string; label: string; href?: string; items?: MenuItem[]; cols?: 1 | 2; footer?: MenuItem; accent?: boolean; wide?: boolean };

const NAV: NavEntry[] = [
  { id: "new", label: "New in", href: "/shop?sort=newest" },
  {
    id: "women", label: "Women", cols: 1,
    items: [
      { href: "/shop?gender=women&category=dresses", label: "Dresses" },
      { href: "/shop?gender=women&category=tops", label: "Tops" },
      { href: "/shop?gender=women&category=skirts", label: "Skirts" },
      { href: "/shop?gender=women&category=jeans", label: "Jeans" },
      { href: "/shop?gender=women&category=jackets", label: "Jackets" },
      { href: "/shop?gender=women&category=sets", label: "Co-ord sets" },
      { href: "/shop?gender=women&category=shoes", label: "Sandals & shoes" },
    ],
    footer: { href: "/shop?gender=women", label: "Shop all women" },
  },
  {
    id: "men", label: "Men", cols: 1,
    items: [
      { href: "/shop?gender=men&category=shirts", label: "Shirts" },
      { href: "/shop?gender=men&category=tshirts", label: "T-shirts" },
      { href: "/shop?gender=men&category=hoodies", label: "Hoodies" },
      { href: "/shop?gender=men&category=jackets", label: "Jackets" },
      { href: "/shop?gender=men&category=trousers", label: "Trousers" },
    ],
    footer: { href: "/shop?gender=men", label: "Shop all men" },
  },
  {
    id: "wigs", label: "Wigs", cols: 1,
    items: [
      { href: "/shop?category=wigs", label: "All wigs" },
      { href: "/shop?category=wigs&q=straight", label: "Straight" },
      { href: "/shop?category=wigs&q=body%20wave", label: "Body wave" },
      { href: "/shop?category=wigs&q=curly", label: "Curly & deep wave" },
      { href: "/shop?category=wigs&q=bob", label: "Bob wigs" },
      { href: "/shop?category=wigs&q=braided", label: "Braided wigs" },
    ],
    footer: { href: "/shop?category=installations", label: "Book an installation" },
  },
  { id: "unisex", label: "Unisex", href: "/shop?gender=unisex", wide: true },
  {
    id: "categories", label: "Categories", cols: 2,
    items: Object.entries(CATEGORY_LABEL).map(([k, v]) => ({ href: `/shop?category=${k}`, label: v })),
    footer: { href: "/shop", label: "View everything" },
  },
  { id: "sale", label: "Sale", href: "/shop?sale=true", accent: true },
];

/** Small click-to-open dropdown anchored to its own trigger (no full-width overlay). */
function NavDropdown({ entry, open, onToggle, onClose, active }: { entry: NavEntry; open: boolean; onToggle: () => void; onClose: () => void; active: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const down = (e: MouseEvent) => ref.current && !ref.current.contains(e.target as Node) && onClose();
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") { onClose(); (ref.current?.querySelector("button") as HTMLButtonElement | null)?.focus(); }
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        const links = Array.from(listRef.current?.querySelectorAll<HTMLAnchorElement>("a") ?? []);
        const i = links.indexOf(document.activeElement as HTMLAnchorElement);
        links[(i + (e.key === "ArrowDown" ? 1 : -1) + links.length) % links.length]?.focus();
      }
    };
    document.addEventListener("mousedown", down);
    document.addEventListener("keydown", key);
    return () => { document.removeEventListener("mousedown", down); document.removeEventListener("keydown", key); };
  }, [open, onClose]);

  return (
    <div ref={ref} className="relative">
      <button onClick={onToggle} aria-expanded={open} aria-haspopup="menu" className={cn("navlink inline-flex items-center gap-1", (active || open) && "is-active")}>
        {(active || open) && <span className="absolute inset-0 -z-10 rounded-xl bg-fg/[.06]" />}
        {entry.label}
        <ChevronDown className={cn("h-3.5 w-3.5 opacity-60 transition-transform duration-300 ease-sv", open && "rotate-180")} />
      </button>
      <AnimatePresence>
        {open && (
          <motion.div
            ref={listRef}
            role="menu"
            initial={{ opacity: 0, y: -6, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -4, scale: 0.98 }}
            transition={{ duration: 0.16, ease: [0.2, 0.8, 0.2, 1] }}
            className={cn("menu-panel absolute left-0 top-[calc(100%+12px)] z-50 origin-top-left", entry.cols === 2 ? "w-[340px]" : "w-56")}
          >
            <div className={cn("grid gap-0.5", entry.cols === 2 && "grid-cols-2")}>
              {entry.items!.map((it, i) => (
                <motion.div key={it.href} initial={{ opacity: 0, x: -4 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.015 * i }}>
                  <Link href={it.href} role="menuitem" onClick={onClose} className="group flex items-center justify-between rounded-xl px-3 py-2 text-sm text-fg-muted outline-none transition hover:bg-surface-2 hover:text-fg focus-visible:bg-surface-2 focus-visible:text-fg">
                    {it.label}
                    <ArrowRight className="h-3.5 w-3.5 -translate-x-1 opacity-0 transition group-hover:translate-x-0 group-hover:opacity-60" />
                  </Link>
                </motion.div>
              ))}
            </div>
            {entry.footer && (
              <>
                <div className="my-1.5 h-px bg-line" />
                <Link href={entry.footer.href} role="menuitem" onClick={onClose} className="flex items-center justify-between rounded-xl px-3 py-2 text-sm font-semibold text-ember transition hover:bg-ember-50">
                  {entry.footer.label} <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function useCounts() {
  const lines = useCart((s) => s.lines);
  const saved = useWishlist((s) => s.items.length);
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  return { bag: mounted ? cartCount(lines) : 0, saved: mounted ? saved : 0 };
}

function Badge({ n, className }: { n: number; className?: string }) {
  if (n <= 0) return null;
  return (
    <Bump value={n} className={cn("absolute -right-1 -top-1", className)}>
      <span className="grid h-[18px] min-w-[18px] place-items-center rounded-full bg-ember px-1 text-[10px] font-bold tabular-nums text-white ring-2 ring-surface">{n > 99 ? "99+" : n}</span>
    </Bump>
  );
}

function DesktopNav() {
  const path = usePathname();
  const params = useSearchParams();
  const [open, setOpen] = useState<string | null>(null);
  const close = useCallback(() => setOpen(null), []);
  useEffect(() => setOpen(null), [path, params]);
  const gender = path === "/shop" ? params.get("gender") : null;
  const isActive = (e: NavEntry) => {
    if (path !== "/shop") return false;
    if (e.id === "women" || e.id === "men" || e.id === "unisex") return gender === e.id;
    if (e.id === "sale") return params.get("sale") === "true";
    if (e.id === "new") return params.get("sort") === "newest" && !gender;
    if (e.id === "wigs") return params.get("category") === "wigs" || params.get("category") === "installations";
    if (e.id === "categories") return !!params.get("category") && !gender && !["wigs", "installations"].includes(params.get("category")!);
    return false;
  };
  return (
    <nav className="ml-2 hidden items-center gap-0.5 lg:flex xl:ml-6" aria-label="Main">
      {NAV.map((e) =>
        e.items ? (
          <NavDropdown key={e.id} entry={e} open={open === e.id} active={isActive(e)} onToggle={() => setOpen((o) => (o === e.id ? null : e.id))} onClose={close} />
        ) : (
          <Link key={e.id} href={e.href!} className={cn("navlink", isActive(e) && "is-active", e.accent && "!text-ember", e.wide && "hidden xl:block")}>
            {isActive(e) && <motion.span layoutId="nav-pill" className="absolute inset-0 -z-10 rounded-xl bg-fg/[.06]" transition={{ type: "spring", stiffness: 380, damping: 30 }} />}
            {e.label}
          </Link>
        )
      )}
      <Link href="/fit-finder" className={cn("navlink hidden items-center gap-1.5 2xl:inline-flex", path === "/fit-finder" && "is-active")}>
        {path === "/fit-finder" && <motion.span layoutId="nav-pill" className="absolute inset-0 -z-10 rounded-xl bg-fg/[.06]" transition={{ type: "spring", stiffness: 380, damping: 30 }} />}
        <Ruler className="h-3.5 w-3.5" /> Fit finder
      </Link>
    </nav>
  );
}

export function Navbar() {
  const [scrolled, setScrolled] = useState(false);
  const [hidden, setHidden] = useState(false);
  const [isMac, setIsMac] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const closeMenu = useCallback(() => setMenuOpen(false), []);
  const path = usePathname();
  useEffect(() => setMenuOpen(false), [path]);
  const setBagOpen = useCart((s) => s.setOpen);
  const { bag, saved } = useCounts();

  useEffect(() => {
    setIsMac(/Mac|iPhone|iPad/.test(navigator.platform));
    let last = window.scrollY;
    const onScroll = () => {
      const y = window.scrollY;
      setScrolled(y > 12);
      if (y > 420 && y - last > 6) setHidden(true);
      else if (last - y > 6 || y < 420) setHidden(false);
      last = y;
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  return (
    <>
      <AnimatePresence>
        {menuOpen && (
          <motion.button
            aria-label="Close menu"
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            onClick={closeMenu}
            className="fixed inset-0 z-30 bg-black/40 backdrop-blur-[2px] lg:hidden"
          />
        )}
      </AnimatePresence>
      {/* Phones: edge-to-edge bar that starts at the very top of the screen (under the notch / Dynamic
          Island / status bar), same colour as the page and the browser bar, no border line. Once the page
          scrolls it turns to frosted glass with a soft shadow. Tablets up: the floating liquid-glass bar. */}
      <header
        className={cn(
          "pt-safe sticky top-0 z-40 transition-[transform,background-color,box-shadow] duration-500 ease-sv md:bg-transparent md:pt-0 md:shadow-none md:backdrop-blur-none",
          hidden ? "-translate-y-[120%]" : "translate-y-0",
          scrolled ? "bg-canvas/80 shadow-[0_10px_30px_-22px_rgb(var(--shadow)/.45)] backdrop-blur-xl backdrop-saturate-150" : "bg-canvas"
        )}
        onFocus={() => setHidden(false)}
      >
        <div className={cn("container transition-[padding] duration-500 ease-sv", scrolled ? "md:pt-2" : "md:pt-4")}>
          <div className={cn("relative flex h-14 items-center gap-2 transition-all duration-500 ease-sv md:h-[4.25rem] md:rounded-[1.4rem] md:pl-5 md:pr-2.5 lg:rounded-[1.6rem] xl:pl-6", scrolled ? "md:glass md:glass-sheen md:shadow-lift" : "md:border md:border-line/70 md:bg-surface/75 md:backdrop-blur-xl")}>
            <Link href="/" aria-label="Trey Wardrobe home" className="shrink-0 transition-transform duration-300 hover:scale-[1.03]">
              <Logo />
            </Link>
            <Suspense fallback={null}>
              <DesktopNav />
            </Suspense>
            <div className="ml-auto flex items-center gap-2">
              <button onClick={openSearch} className="hidden h-11 w-52 items-center gap-2.5 rounded-2xl border border-line bg-canvas/70 px-3.5 text-sm text-fg-subtle transition hover:border-line-strong hover:bg-surface hover:text-fg-muted xl:flex 2xl:w-80" aria-label="Search the store">
                <Search className="h-4 w-4 shrink-0" />
                <span className="truncate">Search…</span>
                <span className="ml-auto flex gap-0.5"><kbd className="kbd">{isMac ? "⌘" : "Ctrl"}</kbd><kbd className="kbd">K</kbd></span>
              </button>
              <div className="toolbar">
                <button onClick={openSearch} className="icon-btn xl:hidden" aria-label="Search"><Search className="h-[18px] w-[18px]" /></button>
                <Link href="/wishlist" className="icon-btn hidden lg:grid" aria-label={`Saved items, ${saved}`} title="Saved items">
                  <Heart className="h-[18px] w-[18px]" />
                  <Badge n={saved} />
                </Link>
                <Link href="/track" className="icon-btn hidden lg:grid" aria-label="Track an order" title="Track an order"><Package className="h-[18px] w-[18px]" /></Link>
                <span className="hidden lg:contents"><ThemeToggle /></span>
                <button onClick={() => setBagOpen(true)} data-cart-target className="icon-btn hidden lg:grid" aria-label={`Open bag, ${bag} items`} title="Bag">
                  <ShoppingBag className="h-[18px] w-[18px]" />
                  <Badge n={bag} />
                </button>
                <button onClick={() => setMenuOpen((o) => !o)} className="icon-btn lg:hidden" aria-label={menuOpen ? "Close menu" : "Open menu"} aria-expanded={menuOpen} aria-controls="mobile-menu">
                  {menuOpen ? <X className="h-[18px] w-[18px]" /> : <Menu className="h-[18px] w-[18px]" />}
                  {!menuOpen && <Badge n={bag + saved} />}
                </button>
              </div>
            </div>
            <MobileMenu open={menuOpen} onClose={closeMenu} />
            <TopProgress />
          </div>
        </div>
      </header>
    </>
  );
}

/** Mobile / tablet menu: one button in the header that drops a full feature panel down. */
function MobileMenu({ open, onClose }: { open: boolean; onClose: () => void }) {
  const path = usePathname();
  const setBagOpen = useCart((s) => s.setOpen);
  const { bag, saved } = useCounts();
  const [section, setSection] = useState<string | null>(null);
  const { theme, setTheme } = useTheme();

  useEffect(() => {
    if (!open) return;
    const key = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", key);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.removeEventListener("keydown", key); document.body.style.overflow = prev; };
  }, [open, onClose]);
  useEffect(() => { if (!open) setSection(null); }, [open]);

  const quick = [
    { href: "/", label: "Home", icon: Home },
    { href: "/wishlist", label: "Saved", icon: Heart, n: saved },
    { href: "/track", label: "Orders", icon: Package },
    { href: "/shop", label: "Shop all", icon: Store },
  ];
  const row = "flex w-full items-center justify-between rounded-xl px-3 py-3 text-[15px] font-medium text-fg transition hover:bg-surface-2 active:bg-surface-2";

  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.div
            id="mobile-menu"
            role="menu"
            initial={{ opacity: 0, y: -8, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -6, scale: 0.98 }}
            transition={{ duration: 0.2, ease: [0.2, 0.8, 0.2, 1] }}
            className="menu-panel absolute inset-x-0 top-[calc(100%+8px)] z-10 max-h-[calc(100dvh-5rem-var(--safe-top))] origin-top-right overflow-y-auto overscroll-contain p-2 lg:hidden sm:left-auto sm:w-[22rem]"
          >
            <div className="grid grid-cols-4 gap-1.5 pb-2">
              {quick.map((q) => {
                const on = q.href === "/" ? path === "/" : path === q.href;
                return (
                  <Link key={q.href} href={q.href} onClick={onClose} role="menuitem" className={cn("relative flex flex-col items-center gap-1.5 rounded-xl border border-line px-1 py-3 text-[11px] font-semibold transition", on ? "border-transparent bg-inverse text-inverse-fg" : "bg-surface-2/60 text-fg-muted hover:text-fg")}>
                    <q.icon className="h-[18px] w-[18px]" />
                    {q.label}
                    {!!q.n && <span className="absolute right-2 top-2 grid h-4 min-w-4 place-items-center rounded-full bg-ember px-1 text-[9px] font-bold text-white">{q.n}</span>}
                  </Link>
                );
              })}
            </div>

            <button onClick={() => { onClose(); setBagOpen(true); }} data-cart-target role="menuitem" className="mb-2 flex w-full items-center gap-3 rounded-xl bg-inverse px-3.5 py-3 text-sm font-semibold text-inverse-fg">
              <ShoppingBag className="h-[18px] w-[18px]" />
              Open bag
              <span className="ml-auto rounded-full bg-white/15 px-2 py-0.5 text-xs tabular-nums">{bag} {bag === 1 ? "item" : "items"}</span>
            </button>

            <div className="h-px bg-line" />
            <div className="py-1">
              {NAV.map((e) =>
                e.items ? (
                  <div key={e.id}>
                    <button onClick={() => setSection((s) => (s === e.id ? null : e.id))} aria-expanded={section === e.id} className={row}>
                      {e.label}
                      <ChevronDown className={cn("h-4 w-4 text-fg-subtle transition-transform duration-300 ease-sv", section === e.id && "rotate-180")} />
                    </button>
                    <AnimatePresence initial={false}>
                      {section === e.id && (
                        <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.22, ease: [0.2, 0.8, 0.2, 1] }} className="overflow-hidden">
                          <div className="ml-3 grid grid-cols-2 gap-0.5 border-l border-line pb-1 pl-2">
                            {e.items.map((it) => (
                              <Link key={it.href} href={it.href} onClick={onClose} role="menuitem" className="rounded-lg px-2.5 py-2 text-sm text-fg-muted transition hover:bg-surface-2 hover:text-fg">{it.label}</Link>
                            ))}
                            {e.footer && <Link href={e.footer.href} onClick={onClose} role="menuitem" className="col-span-2 flex items-center justify-between rounded-lg px-2.5 py-2 text-sm font-semibold text-ember transition hover:bg-ember-50">{e.footer.label} <ArrowRight className="h-3.5 w-3.5" /></Link>}
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                ) : (
                  <Link key={e.id} href={e.href!} onClick={onClose} role="menuitem" className={cn(row, e.accent && "!text-ember")}>
                    {e.label}
                    <ArrowRight className="h-4 w-4 text-fg-subtle" />
                  </Link>
                )
              )}
            </div>

            <div className="h-px bg-line" />
            <div className="py-1">
              <Link href="/fit-finder" onClick={onClose} role="menuitem" className={row}><span className="flex items-center gap-2.5"><Ruler className="h-4 w-4 text-fg-muted" /> Fit finder</span><ArrowRight className="h-4 w-4 text-fg-subtle" /></Link>
              <Link href="/try-on" onClick={onClose} role="menuitem" className={row}><span className="flex items-center gap-2.5"><Sparkles className="h-4 w-4 text-fg-muted" /> Virtual try-on</span><ArrowRight className="h-4 w-4 text-fg-subtle" /></Link>
            </div>

            <div className="h-px bg-line" />
            <div className="flex items-center justify-between px-3 py-2.5">
              <span className="text-sm font-medium text-fg-muted">Appearance</span>
              <div className="flex gap-0.5 rounded-xl border border-line bg-surface-2/60 p-0.5">
                {([["light", Sun], ["dark", Moon], ["system", Monitor]] as const).map(([v, I]) => (
                  <button key={v} onClick={() => setTheme(v)} aria-label={`${v} theme`} aria-pressed={theme === v} className={cn("grid h-8 w-9 place-items-center rounded-lg transition", theme === v ? "bg-inverse text-inverse-fg" : "text-fg-muted hover:text-fg")}>
                    <I className="h-4 w-4" />
                  </button>
                ))}
              </div>
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}
