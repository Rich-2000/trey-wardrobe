"use client";
import { AnimatePresence, motion } from "framer-motion";
import { CheckCircle2, Eye, EyeOff, Lock, Mail, ShoppingBag } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Photo } from "@/components/store/ProductVisual";
import { Logo } from "@/components/ui/Logo";
import { api, ApiError } from "@/lib/api";
import { useAdmin } from "@/lib/store";

// The shop's own product photos (served from the site, so they always load), shown as three
// columns that slowly cycle through the range.
const COLUMNS = [
  ["/products/one-shoulder-ruched-slit-maxi.webp", "/products/satin-cowl-neck-mermaid-gown.webp", "/products/rhinestone-bow-strapless-maxi.webp", "/products/tweed-print-bodycon-dress.webp"],
  ["/products/off-shoulder-ruffle-midi-dress.webp", "/products/greek-key-border-kaftan-dress.webp", "/products/draped-off-shoulder-mermaid-gown.webp", "/products/leaf-print-colour-block-midi.webp"],
  ["/products/classic-oversized-denim-jacket.webp", "/products/gold-knot-flat-slides.webp", "/products/rhinestone-ruffle-sleeve-midi-dress.webp", "/products/light-wash-wide-leg-jeans.webp"],
];

function CyclingPhoto({ list, offset }: { list: string[]; offset: number }) {
  const [i, setI] = useState(0);
  useEffect(() => {
    let t: ReturnType<typeof setInterval>;
    const start = setTimeout(() => { t = setInterval(() => setI((n) => (n + 1) % list.length), 4200); }, offset);
    return () => { clearTimeout(start); clearInterval(t); };
  }, [list.length, offset]);
  return (
    <div className="relative h-full w-full">
      <AnimatePresence initial={false}>
        <motion.div key={list[i]} className="absolute inset-0" initial={{ opacity: 0, scale: 1.04 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.9, ease: [0.22, 1, 0.36, 1] }}>
          <Photo src={list[i]} alt="" className="h-full w-full" sizes="260px" />
        </motion.div>
      </AnimatePresence>
    </div>
  );
}

export default function AdminLogin() {
  const router = useRouter();
  const setSession = useAdmin((s) => s.setSession);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const [caps, setCaps] = useState(false);

  useEffect(() => {
    if (useAdmin.getState().token) router.replace("/admin");
  }, [router]);
  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy || cooldown) return;
    setBusy(true);
    setError("");
    try {
      const res = await api<{ access_token: string; admin: { id: string; email: string; name: string } }>("/api/auth/login", {
        method: "POST",
        body: JSON.stringify({ email: email.trim(), password }),
      });
      setSession(res.access_token, res.admin);
      setPassword("");
      router.replace("/admin");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Sign-in failed");
      setCooldown(err instanceof ApiError && (err.status === 423 || err.status === 429) ? 30 : 2);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="admin-mono relative grid min-h-dvh place-items-center overflow-hidden bg-canvas p-3 sm:p-6">
      <div className="sv-liquid" aria-hidden><i /><i /><i /></div>

      <motion.div
        initial={{ opacity: 0, y: 16, scale: 0.99 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
        className="relative z-[1] grid min-h-[min(720px,calc(100dvh-48px))] w-[min(1180px,100%)] overflow-hidden rounded-[2rem] border-[3px] border-deep bg-surface dark:border-line-strong shadow-[0_40px_90px_-40px_rgba(0,0,0,.45)] lg:grid-cols-[minmax(400px,.85fr)_1.15fr]"
      >
        {/* form */}
        <form onSubmit={submit} className="flex flex-col p-7 sm:p-10">
          <Logo />
          <div className="my-auto py-10">
            <h1 className="font-display text-3xl font-bold tracking-tight">Welcome back, Trey</h1>
            <p className="mt-1.5 text-sm text-fg-muted">Sign in to manage orders, stock and your storefront.</p>

            <label className="mt-8 block">
              <span className="label">Email</span>
              <span className="relative block">
                <Mail className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-fg-subtle" />
                <input type="email" required autoComplete="username" maxLength={120} value={email} onChange={(e) => setEmail(e.target.value)} className="field h-[52px] pl-11" placeholder="you@treywardrobe.com" />
              </span>
            </label>
            <label className="mt-4 block">
              <span className="label">Password</span>
              <span className="relative block">
                <Lock className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-fg-subtle" />
                <input
                  type={show ? "text" : "password"}
                  required
                  autoComplete="current-password"
                  maxLength={128}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  onKeyUp={(e) => setCaps(e.getModifierState?.("CapsLock") ?? false)}
                  className="field h-[52px] pl-11 pr-12"
                  placeholder="••••••••••"
                />
                <button type="button" onClick={() => setShow((s) => !s)} className="icon-btn absolute right-2 top-1/2 -translate-y-1/2" aria-label={show ? "Hide password" : "Show password"}>
                  {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </span>
              {caps && <span className="mt-1.5 block text-xs font-medium text-amber-700">Caps Lock is on</span>}
            </label>
            {error && (
              <motion.p initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} role="alert" className="mt-4 rounded-xl bg-rose-50 px-3 py-2.5 text-sm text-rose-700">
                {error}
              </motion.p>
            )}
            <button disabled={busy || cooldown > 0} className="btn-ember mt-6 h-[52px] w-full">
              {busy ? <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" /> : <Lock className="h-4 w-4" />}
              {busy ? "Signing in…" : cooldown > 0 ? `Try again in ${cooldown}s` : "Sign in"}
            </button>
          </div>
        </form>

        {/* illustrated showcase */}
        <div className="relative hidden overflow-hidden bg-surface-2 lg:block">
          <div className="absolute inset-0 grid grid-cols-3 gap-3 p-6 pt-24">
            {COLUMNS.map((list, i) => (
              <motion.div key={i} initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: i === 1 ? -24 : 0 }} transition={{ delay: 0.15 + i * 0.1, duration: 0.7, ease: [0.22, 1, 0.36, 1] }} className="overflow-hidden rounded-[1.4rem] border border-line shadow-pop">
                <CyclingPhoto list={list} offset={i * 1400} />
              </motion.div>
            ))}
          </div>
          <div className="absolute inset-x-0 bottom-0 h-40 bg-gradient-to-t from-surface via-surface/70 to-transparent" />
          {[
            { t: "New order TW-261208-K7Q2M", s: "GH₵420.00 · awaiting payment", I: ShoppingBag, c: "bg-ember text-white", pos: "left-8 top-10" },
            { t: "Payment confirmed", s: "Greek Key Border Kaftan Dress · M", I: CheckCircle2, c: "bg-emerald-500 text-white", pos: "right-8 top-36" },
          ].map((chip, i) => (
            <motion.div
              key={chip.t}
              initial={{ opacity: 0, x: i ? 20 : -20 }}
              animate={{ opacity: 1, x: 0, y: [0, -5, 0] }}
              transition={{ opacity: { delay: 0.6 + i * 0.2 }, x: { delay: 0.6 + i * 0.2 }, y: { duration: 5, repeat: Infinity, delay: i } }}
              className={`glass glass-strong absolute z-10 ${chip.pos} flex w-64 items-center gap-3 rounded-2xl p-2.5 pr-3`}
            >
              <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-xl ${chip.c}`}><chip.I className="h-4 w-4" /></span>
              <span className="min-w-0">
                <span className="block truncate text-[13px] font-semibold">{chip.t}</span>
                <span className="block truncate text-[11px] text-fg-muted">{chip.s}</span>
              </span>
            </motion.div>
          ))}
          <p className="absolute bottom-6 left-8 z-10 font-display text-sm font-semibold text-fg-muted">Every order, live: the moment a customer checks out.</p>
        </div>
      </motion.div>
    </div>
  );
}
