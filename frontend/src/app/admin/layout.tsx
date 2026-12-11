"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import {
  Bell, ChevronsLeft, CornerDownLeft, Download, ExternalLink, LayoutDashboard, LogOut, Menu, Package, Plus,
  ImagePlus, Search, Settings, Shirt, Trash2, Users, Wallet, X,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { ADMIN_EVENT, chime, useAdminApi, viewOnSite } from "@/components/admin/adminApi";
import { Logo, LogoMark } from "@/components/ui/Logo";
import { Bump, TopProgress } from "@/components/ui/motion";
import { ThemeSwitch, ThemeToggle } from "@/components/ui/theme";
import { AdminAvatar, UserCard, useAvatarUpload } from "@/components/admin/UserCard";
import { cn, money, timeAgo } from "@/lib/format";
import { useRealtime, type RtEvent } from "@/lib/realtime";
import { useAdmin } from "@/lib/store";
import { useScrollLock, useVisualViewport } from "@/lib/hooks";

const NAV = [
  { href: "/admin", label: "Overview", icon: LayoutDashboard },
  { href: "/admin/orders", label: "Orders", icon: Package, badge: true },
  { href: "/admin/products", label: "Products", icon: Shirt },
  { href: "/admin/customers", label: "Customers", icon: Users },
  { href: "/admin/settings", label: "Settings", icon: Settings },
];
const isOn = (path: string, h: string) => (h === "/admin" ? path === h : path.startsWith(h));

type Cmd = { id: string; label: string; hint: string; icon: React.ElementType; run: () => void };

function useOutside(ref: React.RefObject<HTMLElement | null>, on: boolean, fn: () => void) {
  useEffect(() => {
    if (!on) return;
    const h = (e: MouseEvent) => ref.current && !ref.current.contains(e.target as Node) && fn();
    const k = (e: KeyboardEvent) => e.key === "Escape" && fn();
    document.addEventListener("mousedown", h);
    document.addEventListener("keydown", k);
    return () => { document.removeEventListener("mousedown", h); document.removeEventListener("keydown", k); };
  }, [ref, on, fn]);
}

/** "Jump to…" palette: pages, actions and live order lookup by reference / name / phone. */
function AdminPalette({ open, onClose, cmds }: { open: boolean; onClose: () => void; cmds: Cmd[] }) {
  const call = useAdminApi();
  const router = useRouter();
  const [q, setQ] = useState("");
  const [i, setI] = useState(0);
  const [orders, setOrders] = useState<Cmd[]>([]);
  useEffect(() => { if (!open) { setQ(""); setI(0); setOrders([]); } }, [open]);
  useScrollLock(open);
  const vv = useVisualViewport(open);
  useEffect(() => {
    const t = q.trim();
    if (t.length < 2) { setOrders([]); return; }
    const h = setTimeout(() => {
      call<{ items: any[] }>(`/api/admin/orders?limit=5&q=${encodeURIComponent(t.slice(0, 60))}`)
        .then((r) => setOrders(r.items.map((o) => ({ id: o.id, label: `${o.reference} · ${o.customer.full_name}`, hint: `${money(o.total)} · ${o.status.replace("_", " ")}`, icon: Package, run: () => router.push(`/admin/orders?open=${o.id}`) }))))
        .catch(() => {});
    }, 200);
    return () => clearTimeout(h);
  }, [q, call, router]);
  const res = useMemo(() => {
    const t = q.trim().toLowerCase();
    return [...orders, ...(t ? cmds.filter((c) => `${c.label} ${c.hint}`.toLowerCase().includes(t)) : cmds)];
  }, [q, cmds, orders]);
  useEffect(() => setI(0), [q]);
  const go = (c?: Cmd) => { if (!c) return; onClose(); c.run(); };

  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.div className="fixed inset-0 z-[95] bg-black/45 backdrop-blur-[3px]" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose} />
          <div className="pointer-events-none fixed inset-x-0 top-0 z-[96] flex h-[100dvh] items-center justify-center px-3 py-4 sm:items-start sm:px-6 sm:pt-[12vh]" style={vv ? { top: vv.top, height: vv.height } : undefined}>
          <motion.div
            role="dialog" aria-modal="true" aria-label="Jump to"
            initial={{ opacity: 0, y: 10, scale: 0.97 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 8, scale: 0.97 }} transition={{ type: "spring", damping: 32, stiffness: 420, mass: 0.7 }}
            onKeyDown={(e) => {
              if (e.key === "ArrowDown") { e.preventDefault(); setI((x) => Math.min(res.length - 1, x + 1)); }
              else if (e.key === "ArrowUp") { e.preventDefault(); setI((x) => Math.max(0, x - 1)); }
              else if (e.key === "Enter") { e.preventDefault(); go(res[i]); }
              else if (e.key === "Escape") onClose();
            }}
            className="pointer-events-auto flex h-[min(32rem,100%)] w-full max-w-[26rem] flex-col overflow-hidden rounded-[1.4rem] border border-line bg-surface shadow-pop sm:h-auto sm:max-h-[min(38rem,72vh)] sm:max-w-xl sm:rounded-2xl"
          >
            <div className="flex items-center gap-3 border-b border-line px-4">
              <Search className="h-4 w-4 text-fg-subtle" />
              <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} maxLength={60} placeholder="Jump to a page, action or order…" enterKeyHint="go" className="h-12 min-w-0 flex-1 bg-transparent text-sm text-fg outline-none placeholder:text-fg-subtle" />
            </div>
            <div className="scroll-thin min-h-0 flex-1 overflow-y-auto overscroll-contain p-2" role="listbox">
              {res.length === 0 ? (
                <p className="py-10 text-center text-sm text-fg-muted">No matches for “{q}”.</p>
              ) : (
                res.map((c, n) => (
                  <button key={c.id} role="option" aria-selected={n === i} onMouseMove={() => setI(n)} onClick={() => go(c)} className={cn("flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm", n === i && "bg-surface-2")}>
                    <span className={cn("grid h-7 w-7 place-items-center rounded-lg", n === i ? "bg-ember/10 text-ember" : "bg-surface-2 text-fg-muted")}><c.icon className="h-4 w-4" /></span>
                    <span className="min-w-0 flex-1"><span className="block truncate font-medium">{c.label}</span><span className="block truncate text-xs text-fg-muted">{c.hint}</span></span>
                    {n === i && <CornerDownLeft className="h-3.5 w-3.5 text-fg-subtle" />}
                  </button>
                ))
              )}
            </div>
          </motion.div>
          </div>
        </>
      )}
    </AnimatePresence>
  );
}

type Note = { id: string; title: string; body: string; at: string; link: string; read: boolean };

function Notifications({ notes, setNotes }: { notes: Note[]; setNotes: React.Dispatch<React.SetStateAction<Note[]>> }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const router = useRouter();
  useOutside(ref, open, useCallback(() => setOpen(false), []));
  const unread = notes.filter((n) => !n.read).length;
  return (
    <div ref={ref} className="relative">
      <button onClick={() => setOpen((o) => !o)} className={cn("icon-btn", open && "bg-surface-2 text-fg")} aria-label={`Notifications${unread ? `, ${unread} unread` : ""}`}>
        <Bell className={cn("h-[18px] w-[18px]", open && "animate-[ring_.5s_ease]")} />
        {unread > 0 && (
          <Bump value={unread} className="absolute -right-1 -top-1">
            <span className="grid h-[18px] min-w-[18px] place-items-center rounded-full bg-ember px-1 text-[10px] font-bold text-white ring-2 ring-surface">{unread}</span>
          </Bump>
        )}
      </button>
      <AnimatePresence>
        {open && (
          <motion.div initial={{ opacity: 0, y: -6, scale: 0.97 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -6, scale: 0.97 }} transition={{ duration: 0.16 }} className="menu-panel fixed inset-x-3 top-[calc(4.25rem+var(--safe-top))] z-50 origin-top !p-0 sm:absolute sm:inset-x-auto sm:right-0 sm:top-11 sm:w-[360px] sm:origin-top-right">
            <div className="flex items-center justify-between border-b border-line px-4 py-3">
              <p className="text-sm font-semibold">Live activity {unread > 0 && <span className="ml-1 rounded-full bg-ember-50 px-1.5 py-0.5 text-[11px] font-bold text-ember-700">{unread} new</span>}</p>
              {unread > 0 && <button onClick={() => setNotes((n) => n.map((x) => ({ ...x, read: true })))} className="text-xs font-medium text-ember hover:underline">Mark all read</button>}
            </div>
            <div className="scroll-thin max-h-[min(360px,calc(100dvh-10rem))] overflow-y-auto overscroll-contain">
              {notes.length === 0 ? (
                <p className="px-4 py-10 text-center text-sm text-fg-muted">New orders and payment reports appear here live.</p>
              ) : (
                notes.map((n) => (
                  <button key={n.id} onClick={() => { setNotes((all) => all.map((x) => (x.id === n.id ? { ...x, read: true } : x))); setOpen(false); router.push(n.link); }} className={cn("flex w-full gap-3 border-b border-line/60 px-4 py-3 text-left last:border-0 hover:bg-surface-2", !n.read && "bg-ember/[.04]")}>
                    <span className={cn("mt-1.5 h-2 w-2 shrink-0 rounded-full", n.read ? "bg-line-strong" : "bg-ember")} />
                    <span className="min-w-0 flex-1">
                      <span className={cn("block text-sm", n.read ? "text-fg-muted" : "font-medium")}>{n.title}</span>
                      <span className="block truncate text-xs text-fg-muted">{n.body}</span>
                      <span className="text-[11px] text-fg-subtle">{timeAgo(n.at)}</span>
                    </span>
                  </button>
                ))
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function AccountMenu({ onSignOut }: { onSignOut: () => void }) {
  const admin = useAdmin((s) => s.admin);
  const photo = useAvatarUpload();
  const photoInput = useRef<HTMLInputElement>(null);
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useOutside(ref, open, useCallback(() => setOpen(false), []));
  return (
    <div ref={ref} className="relative">
      <button onClick={() => setOpen((o) => !o)} aria-label="Account menu" className={cn("ml-0.5 grid h-8 w-8 place-items-center rounded-full ring-2 transition active:scale-95", open ? "ring-ember/40" : "ring-transparent hover:ring-ember/20")}>
        <AdminAvatar admin={admin} size={32} />
      </button>
      <input ref={photoInput} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={(e) => { photo.upload(e.target.files?.[0]); e.target.value = ""; }} />
      <AnimatePresence>
        {open && (
          <motion.div initial={{ opacity: 0, y: -6, scale: 0.97 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -6, scale: 0.97 }} transition={{ duration: 0.16 }} className="menu-panel fixed inset-x-3 top-[calc(4.25rem+var(--safe-top))] z-50 max-h-[calc(100dvh-5.5rem-var(--safe-top))] origin-top overflow-y-auto overscroll-contain sm:absolute sm:inset-x-auto sm:right-0 sm:top-11 sm:w-72 sm:origin-top-right">
            <div className="flex items-center gap-3 px-3 py-2">
              <AdminAvatar admin={admin} size={40} />
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold">{admin?.name ?? "Trey"}</p>
                <p className="truncate text-xs text-fg-muted">{admin?.email}</p>
              </div>
            </div>
            <button onClick={() => { setOpen(false); photoInput.current?.click(); }} className="menu-item"><ImagePlus className="h-4 w-4 text-fg-subtle" /> {admin?.avatar ? "Change photo" : "Add a photo"}</button>
            {admin?.avatar && (
              <button onClick={() => { setOpen(false); photo.remove(); }} className="menu-item"><Trash2 className="h-4 w-4 text-fg-subtle" /> Remove photo</button>
            )}
            <div className="my-1 h-px bg-line" />
            <div className="px-2 pb-1.5 pt-1">
              <p className="mb-1.5 px-1 text-[11px] font-semibold uppercase tracking-wide text-fg-subtle">Appearance</p>
              <ThemeSwitch />
            </div>
            <div className="my-1 h-px bg-line" />
            <button onClick={() => { setOpen(false); router.push("/admin/settings"); }} className="menu-item"><Settings className="h-4 w-4 text-fg-subtle" /> Settings & security</button>
            <button onClick={() => { setOpen(false); viewOnSite("/"); }} className="menu-item"><ExternalLink className="h-4 w-4 text-fg-subtle" /> View site</button>
            <button onClick={onSignOut} className="menu-item text-rose-600 hover:bg-rose-50"><LogOut className="h-4 w-4" /> Sign out</button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

/** Phone and tablet navigation. Slides in from the right; swipe right, tap outside or press Escape to close. */
function MobileDrawer({ onClose, nav, user }: { onClose: () => void; nav: React.ReactNode; user: React.ReactNode }) {
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    closeRef.current?.focus();
    const key = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", key);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.removeEventListener("keydown", key); document.body.style.overflow = prev; };
  }, [onClose]);


  return (
    <>
      <motion.div className="fixed inset-0 z-50 bg-black/45 backdrop-blur-[2px] lg:hidden" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose} />
      <motion.aside
        id="admin-drawer"
        role="dialog"
        aria-modal="true"
        aria-label="Admin menu"
        initial={{ x: "100%" }}
        animate={{ x: 0 }}
        exit={{ x: "100%" }}
        transition={{ type: "spring", damping: 32, stiffness: 320 }}
        drag="x"
        dragConstraints={{ left: 0, right: 0 }}
        dragElastic={{ left: 0, right: 0.4 }}
        onDragEnd={(_, info) => { if (info.offset.x > 80 || info.velocity.x > 500) onClose(); }}
        className="fixed inset-y-0 right-0 z-50 flex rounded-l-[24px] w-[300px] max-w-[88vw] flex-col admin-side text-[rgb(var(--side-fg))] shadow-pop lg:hidden"
      >
        <div className="pt-safe flex h-[calc(4rem+var(--safe-top))] shrink-0 items-center justify-between pl-5 pr-3">
          <Logo />
          <button ref={closeRef} onClick={onClose} className="grid h-10 w-10 place-items-center rounded-xl transition hover:bg-[rgb(var(--side-fg)/.1)] active:scale-95" aria-label="Close menu"><X className="h-5 w-5" /></button>
        </div>

        <div className="sidebar-scroll min-h-0 flex-1 overflow-y-auto overscroll-contain pb-3">
          {nav}
        </div>

        <div className="shrink-0 border-t border-[rgb(var(--side-fg)/.08)] px-4 pt-3" style={{ paddingBottom: "max(1rem, env(safe-area-inset-bottom))" }}>
          {user}
        </div>
      </motion.aside>
    </>
  );
}

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const router = useRouter();
  const { token, logout } = useAdmin();
  const call = useAdminApi();
  const [ready, setReady] = useState(false);
  const [pending, setPending] = useState(0);
  const [collapsed, setCollapsed] = useState(false);
  const [drawer, setDrawer] = useState(false);
  const [cmdOpen, setCmdOpen] = useState(false);
  const [notes, setNotes] = useState<Note[]>([]);
  const [isMac, setIsMac] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const panel = useRef<HTMLDivElement>(null);
  const isLogin = path === "/admin/login";

  useEffect(() => {
    setIsMac(/Mac|iPhone|iPad/.test(navigator.platform));
    try { setCollapsed(localStorage.getItem("trey-admin-nav") === "1"); } catch {}
  }, []);
  useEffect(() => { try { localStorage.setItem("trey-admin-nav", collapsed ? "1" : "0"); } catch {} }, [collapsed]);
  useEffect(() => { panel.current?.scrollTo({ top: 0 }); setDrawer(false); }, [path]);
  // phones scroll the window, desktop scrolls the rounded panel: either one frosts the header
  useEffect(() => {
    const el = panel.current;
    const read = () => setScrolled(window.scrollY > 4 || (el?.scrollTop ?? 0) > 4);
    read();
    window.addEventListener("scroll", read, { passive: true });
    el?.addEventListener("scroll", read, { passive: true });
    return () => { window.removeEventListener("scroll", read); el?.removeEventListener("scroll", read); };
  }, [ready, isLogin]);
  useEffect(() => {
    const h = (e: KeyboardEvent) => { if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") { e.preventDefault(); setCmdOpen((o) => !o); } };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, []);

  useEffect(() => {
    if (isLogin) return setReady(true);
    const t = setTimeout(() => {
      const tok = useAdmin.getState().token;
      if (!tok) return router.replace("/admin/login");
      call<NonNullable<ReturnType<typeof useAdmin.getState>["admin"]>>("/api/auth/me").then((me) => { useAdmin.getState().setAdmin(me); setReady(true); }).catch(() => {});
    }, 0);
    return () => clearTimeout(t);
  }, [isLogin, router, call]);

  useEffect(() => {
    if (!ready || isLogin) return;
    const refresh = () => call<{ total: number }>("/api/admin/orders?status=pending_payment&limit=1").then((r) => setPending(r.total)).catch(() => {});
    refresh();
    window.addEventListener(ADMIN_EVENT, refresh);
    return () => window.removeEventListener(ADMIN_EVENT, refresh);
  }, [ready, isLogin, call]);

  const signOut = useCallback(() => { logout(); router.replace("/admin/login"); }, [logout, router]);

  const live = useRealtime(
    "admin",
    (e: RtEvent) => {
      window.dispatchEvent(new CustomEvent(ADMIN_EVENT, { detail: e }));
      const o = e.data;
      if (e.event === "order.created" || e.event === "order.payment_claimed") {
        chime();
        const created = e.event === "order.created";
        const title = created ? `New order ${o.reference}` : `${o.customer.full_name} reports payment`;
        const body = created ? `${o.customer.full_name} · ${money(o.total)} · call ${o.customer.contact_phone || o.customer.phone}` : `${o.reference} · ${money(o.total)} · Txn ${o.payment.transaction_id || "not given"}`;
        setNotes((n) => [{ id: `${e.event}-${o.id}-${Date.now()}`, title, body, at: new Date().toISOString(), link: `/admin/orders?open=${o.id}`, read: false }, ...n].slice(0, 30));
        (created ? toast.success : toast.info)(title, { description: body, action: { label: "Open", onClick: () => router.push(`/admin/orders?open=${o.id}`) }, duration: 10000 });
        if (document.hidden && "Notification" in window && Notification.permission === "granted") new Notification(title, { body, icon: "/icon.svg" });
      }
    },
    !isLogin && ready ? token : null
  );
  useEffect(() => {
    if (ready && !isLogin && "Notification" in window && Notification.permission === "default") Notification.requestPermission().catch(() => {});
  }, [ready, isLogin]);

  const cmds: Cmd[] = useMemo(() => [
    ...NAV.map((n) => ({ id: n.href, label: n.label, hint: "Go to page", icon: n.icon, run: () => router.push(n.href) })),
    { id: "new-product", label: "Add a new product", hint: "Products", icon: Plus, run: () => router.push("/admin/products?new=1") },
    { id: "pending", label: "Orders awaiting payment", hint: "Orders", icon: Wallet, run: () => router.push("/admin/orders?status=pending_payment") },
    { id: "view-site", label: "View the live site", hint: "Shop", icon: ExternalLink, run: () => viewOnSite("/") },
    { id: "demo", label: "Manage demo items", hint: "Products", icon: Shirt, run: () => router.push("/admin/products?filter=fallback") },
    { id: "export", label: "Export orders (CSV)", hint: "Orders", icon: Download, run: () => router.push("/admin/orders") },
    { id: "store", label: "Open the storefront", hint: "New tab", icon: ExternalLink, run: () => window.open("/", "_blank", "noopener") },
    { id: "out", label: "Sign out", hint: "Account", icon: LogOut, run: signOut },
  ], [router, signOut]);

  if (isLogin) return <>{children}</>;
  if (!ready)
    return (
      <div className="admin-mono grid min-h-screen place-items-center bg-canvas">
        <LogoMark className="h-14 w-14 animate-pulse" />
      </div>
    );


  const NavList = ({ rail = false, drawer: inDrawer = false, onNavigate }: { rail?: boolean; drawer?: boolean; onNavigate?: () => void }) => (
    <nav aria-label="Admin" className={cn("py-2", inDrawer ? "px-3" : "pl-3")}>
      <p className={cn("px-3 pb-2 text-[10.5px] font-semibold uppercase tracking-[.08em] text-[rgb(var(--side-fg)/.5)]", rail && "sr-only")}>Store</p>
      <ul className="space-y-1">
        {NAV.map((n) => {
          const on = isOn(path, n.href);
          return (
            <li key={n.href}>
              <Link
                href={n.href}
                onClick={onNavigate}
                aria-current={on ? "page" : undefined}
                title={rail ? n.label : undefined}
                className={cn(
                  "relative flex items-center gap-3 pl-3.5 pr-3 font-medium transition-colors",
                  inDrawer ? "h-12 rounded-2xl text-[15px] active:scale-[.98]" : "h-10 rounded-l-[18px] text-[13px]",
                  on
                    ? inDrawer ? "bg-canvas text-fg shadow-card" : "sv-nav-active"
                    : "text-[rgb(var(--side-fg)/.75)] hover:bg-[rgb(var(--side-fg)/.08)] hover:text-[rgb(var(--side-fg))]",
                  rail && "justify-center pl-0 pr-3"
                )}
              >
                <n.icon className="h-[18px] w-[18px] shrink-0" strokeWidth={on ? 2.2 : 1.8} />
                {!rail && <span className="truncate">{n.label}</span>}
                {n.badge && pending > 0 && (
                  <Bump value={pending} className={cn(rail ? "absolute right-3 top-1" : "ml-auto")}>
                    <span className={cn("grid min-w-[18px] place-items-center rounded-full px-1.5 text-[10px] font-bold leading-[18px]", "bg-ember text-white")}>{pending}</span>
                  </Bump>
                )}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );

  return (
    <div className="admin-mono min-h-screen bg-canvas lg:h-dvh lg:min-h-0 lg:overflow-hidden admin-shell">
      {/* desktop sidebar: deep frame */}
      <aside className={cn("fixed inset-y-0 left-0 z-40 hidden flex-col admin-side text-[rgb(var(--side-fg))] transition-[width] duration-300 ease-sv lg:flex", collapsed ? "w-[76px]" : "w-[244px]")}>
        <div className={cn("flex h-16 shrink-0 items-center", collapsed ? "justify-center" : "justify-between pl-5 pr-3")}>
          {collapsed ? (
            <button onClick={() => setCollapsed(false)} aria-label="Expand sidebar" className="rounded-xl p-1 hover:bg-[rgb(var(--side-fg)/.1)]"><LogoMark /></button>
          ) : (
            <>
              <Logo />
              <button onClick={() => setCollapsed(true)} aria-label="Collapse sidebar" className="grid h-8 w-8 place-items-center rounded-lg text-[rgb(var(--side-fg)/.6)] hover:bg-[rgb(var(--side-fg)/.1)] hover:text-[rgb(var(--side-fg))]"><ChevronsLeft className="h-4 w-4" /></button>
            </>
          )}
        </div>
        <div className="sidebar-scroll min-h-0 flex-1 overflow-y-auto overflow-x-hidden"><NavList rail={collapsed} /></div>
        <div className={cn("mb-4 shrink-0", collapsed ? "px-2" : "px-4")}>
          <UserCard live={live} compact={collapsed} />
        </div>
      </aside>

      {/* phones and tablets: everything lives in this drawer (no bottom bar) */}
      <AnimatePresence>
        {drawer && (
          <MobileDrawer
            onClose={() => setDrawer(false)}
            nav={<NavList drawer onNavigate={() => setDrawer(false)} />}
            user={<UserCard live={live} />}
          />
        )}
      </AnimatePresence>

      {/* the rounded working panel (scrolls on its own on desktop) */}
      <div ref={panel} className={cn("mp-panel min-w-0 overflow-x-clip bg-canvas lg:fixed lg:bottom-3 lg:right-3 lg:top-3 lg:overflow-y-auto lg:rounded-[24px] lg:transition-[left] lg:duration-300 lg:ease-sv", collapsed ? "lg:left-[76px]" : "lg:left-[244px]")}>
        {/* Phones and tablets: the header starts at the very top of the screen (under the notch / status bar),
            matches the browser bar colour exactly and has no border line; it frosts with a soft shadow once
            the page scrolls. Desktop keeps the hairline inside the rounded panel. */}
        <header className={cn(
          "pt-safe sticky top-0 z-30 flex h-[calc(4rem+var(--safe-top))] items-center gap-3 pl-[max(.75rem,env(safe-area-inset-left))] pr-[max(.75rem,env(safe-area-inset-right))] transition-[background-color,box-shadow] duration-300 sm:px-6 lg:h-16 lg:border-b lg:border-line/70 lg:bg-canvas/85 lg:pt-0 lg:shadow-none lg:backdrop-blur-xl lg:px-7",
          scrolled ? "bg-canvas/85 shadow-[0_10px_30px_-22px_rgb(0_0_0/.45)] backdrop-blur-xl backdrop-saturate-150" : "bg-canvas"
        )}>
          <TopProgress />
          <Link href="/admin" aria-label="Trey Wardrobe admin home" className="shrink-0 transition active:scale-95 lg:hidden">
            <LogoMark className="h-9 w-9 sm:hidden" />
            <span className="hidden sm:inline-flex"><Logo /></span>
          </Link>
          <button onClick={() => setCmdOpen(true)} className="hidden h-10 min-w-0 max-w-md flex-1 items-center gap-2.5 rounded-xl border border-line bg-surface px-3 text-[13px] text-fg-subtle shadow-card transition hover:border-line-strong md:flex">
            <Search className="h-4 w-4" />
            <span className="truncate">Jump to a page, action or order…</span>
            <span className="ml-auto flex gap-0.5"><kbd className="kbd">{isMac ? "⌘" : "Ctrl"}</kbd><kbd className="kbd">K</kbd></span>
          </button>
          <div className="ml-auto flex shrink-0 items-center gap-2 sm:toolbar sm:gap-1">
            <button
              onClick={() => viewOnSite(path.startsWith("/admin/products") ? "/shop" : "/")}
              className="group mr-1 inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl bg-ember px-3 text-[13px] font-semibold text-white shadow-ember transition hover:bg-ember-600 active:scale-95"
              title="Open the shop in a tab to check your changes"
            >
              <ExternalLink className="h-4 w-4 transition group-hover:-translate-y-px group-hover:translate-x-px" />
              <span className="hidden sm:inline">View site</span>
            </button>
            <button onClick={() => setCmdOpen(true)} className="icon-btn md:hidden" aria-label="Search"><Search className="h-[18px] w-[18px]" /></button>
            {/* phones set the theme from the account menu instead */}
            <div className="hidden md:block"><ThemeToggle /></div>
            <Notifications notes={notes} setNotes={setNotes} />
            <AccountMenu onSignOut={signOut} />
            <button onClick={() => setDrawer(true)} className="icon-btn h-10 w-10 lg:hidden" aria-label="Open menu" aria-expanded={drawer} aria-controls="admin-drawer">
              <Menu className="h-5 w-5" />
              {pending > 0 && <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-ember ring-2 ring-canvas" />}
            </button>
          </div>
        </header>
        <main key={path} className="mx-auto w-full min-w-0 max-w-[1400px] animate-rise px-3 pb-10 pt-5 sm:px-6 lg:px-7 lg:pt-7">{children}</main>
      </div>

      <AdminPalette open={cmdOpen} onClose={() => setCmdOpen(false)} cmds={cmds} />
    </div>
  );
}
