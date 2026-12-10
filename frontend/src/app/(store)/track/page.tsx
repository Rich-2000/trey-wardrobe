"use client";
import { AnimatePresence, motion } from "framer-motion";
import { Check, Clock, Package, PhoneCall, Search, Truck, XCircle } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { PaymentModal } from "@/components/store/PaymentModal";
import { ProductVisual } from "@/components/store/ProductVisual";
import { api, ApiError, type OrderResponse } from "@/lib/api";
import { cn, dateTime, money, sizeLabel, STATUS_META } from "@/lib/format";
import { useRealtime } from "@/lib/realtime";

const FLOW = [
  ["pending_payment", "Order received", Clock],
  ["payment_confirmed", "Payment confirmed", Check],
  ["processing", "Being prepared", Package],
  ["shipped", "On the way", Truck],
  ["delivered", "Delivered", Check],
] as const;

const CUSTOMER_COPY: Record<string, string> = {
  pending_payment: "Order received",
  payment_confirmed: "Payment confirmed by Trey",
  processing: "Your order is being prepared",
  shipped: "Your order is on the way",
  delivered: "Delivered. Enjoy!",
  cancelled: "Order cancelled",
};

const timeOnly = (iso: string) => new Date(iso).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

function ago(iso: string | null, now: number) {
  if (!iso) return "";
  const s = Math.max(0, Math.round((now - new Date(iso).getTime()) / 1000));
  if (s < 10) return "just now";
  if (s < 60) return `${s}s ago`;
  const m = Math.round(s / 60);
  return m < 60 ? `${m} min ago` : `${Math.round(m / 60)} h ago`;
}

// Remembered only for this browser tab, so a closed tab or a shared device never shows the order again.
const LAST_ORDER = "trey-last-order";

function TrackInner() {
  const params = useSearchParams();
  const [ref, setRef] = useState(params.get("ref") ?? "");
  const [phone, setPhone] = useState(params.get("phone") ?? "");
  const [data, setData] = useState<OrderResponse | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [pay, setPay] = useState(false);
  const [checkedAt, setCheckedAt] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [flash, setFlash] = useState(0);
  const lastStatus = useRef<string | null>(null);
  const creds = useRef({ ref: "", phone: "" });

  const lookup = useCallback(async (r: string, p: string, quiet = false) => {
    if (!r || !p) return;
    if (!quiet) setBusy(true);
    try {
      const res = await api<OrderResponse>(`/api/orders/track/${encodeURIComponent(r.trim().toUpperCase())}?phone=${encodeURIComponent(p.trim())}`);
      const prev = lastStatus.current;
      lastStatus.current = res.order.status;
      creds.current = { ref: r, phone: p };
      setData(res);
      setError("");
      setCheckedAt(new Date().toISOString());
      try { sessionStorage.setItem(LAST_ORDER, JSON.stringify({ ref: res.order.reference, phone: p })); } catch {}
      if (quiet && prev && prev !== res.order.status) {
        setFlash((n) => n + 1);
        const msg = CUSTOMER_COPY[res.order.status] ?? STATUS_META[res.order.status].label;
        (res.order.status === "cancelled" ? toast.error : toast.success)(msg, { description: res.order.reference });
        try { navigator.vibrate?.(60); } catch {}
      }
    } catch (e) {
      if (!quiet) {
        setData(null);
        setError(e instanceof ApiError ? (e.status === 404 ? "We couldn't find an order with that reference and phone number." : e.message) : "Something went wrong");
      }
    } finally {
      if (!quiet) setBusy(false);
    }
  }, []);

  const refresh = useCallback(() => lookup(creds.current.ref, creds.current.phone, true), [lookup]);

  useEffect(() => {
    let r = params.get("ref") ?? "";
    let p = params.get("phone") ?? "";
    try { localStorage.removeItem(LAST_ORDER); } catch {} // older versions kept it for good
    if (r || p) {
      // keep the phone number out of the address bar and browser history
      window.history.replaceState(null, "", window.location.pathname);
    } else {
      try {
        const last = JSON.parse(sessionStorage.getItem(LAST_ORDER) || "null");
        if (last?.ref) { r = last.ref; p = last.phone; setRef(r); setPhone(p); }
      } catch {}
    }
    if (r && p) lookup(r, p);
  }, [params, lookup]);

  const clear = () => {
    try { sessionStorage.removeItem(LAST_ORDER); } catch {}
    creds.current = { ref: "", phone: "" };
    lastStatus.current = null;
    setData(null);
    setError("");
    setRef("");
    setPhone("");
  };

  const o = data?.order;
  const finished = !!o && ["delivered", "cancelled"].includes(o.status);

  // Live: Trey's changes are pushed to this page over a socket scoped to this one order.
  const live = useRealtime(
    "order",
    (e) => {
      if (e.event === "order.updated") refresh();
      if (e.event === "order.removed") { setData(null); setError("This order is no longer available. Contact Trey if this is unexpected."); }
    },
    o && !finished ? data?.live_token : null
  );

  // Fallback while the socket is down: gentle polling, plus a refresh when the tab comes back.
  useEffect(() => {
    if (!o || finished || live === "live") return;
    const t = setInterval(() => document.visibilityState === "visible" && refresh(), 20_000);
    return () => clearInterval(t);
  }, [o, finished, live, refresh]);
  useEffect(() => {
    const onVis = () => document.visibilityState === "visible" && creds.current.ref && refresh();
    document.addEventListener("visibilitychange", onVis);
    return () => document.removeEventListener("visibilitychange", onVis);
  }, [refresh]);
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 15_000);
    return () => clearInterval(t);
  }, []);

  const stepIdx = o ? FLOW.findIndex(([s]) => s === o.status) : -1;
  const reachedAt = (s: string) => o?.history.find((h) => h.status === s)?.at;
  const timeline = o ? [...o.history].reverse() : [];

  return (
    <div className="container max-w-4xl pt-6">
      <h1 className="font-display text-4xl font-bold tracking-tight md:text-5xl">Track your order</h1>
      <form onSubmit={(e) => { e.preventDefault(); lastStatus.current = null; lookup(ref, phone); }} className="glass mt-6 grid gap-3 rounded-[2rem] p-4 sm:grid-cols-[1fr_1fr_auto]">
        <input value={ref} onChange={(e) => setRef(e.target.value)} maxLength={20} placeholder="Order reference, e.g. TW-261208-ABCDE" className="field font-mono uppercase" aria-label="Order reference" />
        <input value={phone} onChange={(e) => setPhone(e.target.value)} maxLength={16} inputMode="tel" placeholder="Phone used at checkout" className="field" aria-label="Phone number" />
        <button disabled={busy} className="btn-primary">
          <Search className="h-4 w-4" /> {busy ? "Checking…" : "Track"}
        </button>
      </form>
      {data && (
        <div className="mt-3 flex justify-end">
          <button type="button" onClick={clear} className="text-sm font-semibold text-fg-muted underline-offset-4 transition hover:text-fg hover:underline">
            Track a different order
          </button>
        </div>
      )}
      {error && <p className="mt-4 rounded-2xl bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</p>}

      {o && (
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="mt-8 space-y-6">
          <div className="rounded-[2rem] bg-surface p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="font-mono text-sm text-ink-500">{o.reference}</p>
                <p className="font-display text-2xl font-bold">Hi {o.customer.full_name.split(" ")[0]}, here’s your order</p>
              </div>
              <div className="flex flex-col items-end gap-1.5">
                <AnimatePresence mode="popLayout">
                  <motion.span
                    key={`${o.status}-${flash}`}
                    initial={{ scale: 0.85, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    transition={{ type: "spring", stiffness: 420, damping: 22 }}
                    className={cn("inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-sm font-semibold", STATUS_META[o.status].tone)}
                  >
                    <span className={cn("h-2 w-2 rounded-full", STATUS_META[o.status].dot)} /> {STATUS_META[o.status].label}
                  </motion.span>
                </AnimatePresence>
                {!finished && (
                  <span className="flex items-center gap-1.5 text-[11px] text-fg-muted" title={live === "live" ? "Changes from Trey appear here instantly" : "Reconnecting; checking every 20 seconds meanwhile"}>
                    <span className="relative flex h-2 w-2">
                      {live === "live" && <span className="absolute inline-flex h-full w-full animate-ping2 rounded-full bg-emerald-400" />}
                      <span className={cn("relative inline-flex h-2 w-2 rounded-full", live === "live" ? "bg-emerald-500" : "bg-amber-400")} />
                    </span>
                    {live === "live" ? "Live updates on" : "Reconnecting…"} · updated {ago(checkedAt, now)}
                  </span>
                )}
              </div>
            </div>

            {o.status === "cancelled" ? (
              <p className="mt-6 flex items-center gap-2 text-rose-600"><XCircle className="h-5 w-5" /> This order was cancelled. Contact Trey if this is unexpected.</p>
            ) : (
              <ol className="mt-8 grid grid-cols-5 gap-2">
                {FLOW.map(([s, label, Icon], i) => {
                  const at = reachedAt(s);
                  return (
                    <li key={s} className="flex flex-col items-center text-center">
                      <div className="relative flex w-full items-center">
                        <div className={cn("h-1 flex-1 rounded-full", i === 0 ? "bg-transparent" : "bg-ink/10")}>
                          {i > 0 && <motion.div initial={false} animate={{ width: i <= stepIdx ? "100%" : "0%" }} transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }} className="h-full rounded-full bg-ember" />}
                        </div>
                        <motion.div initial={false} animate={{ scale: i === stepIdx ? 1.12 : 1 }} className={cn("relative grid h-10 w-10 shrink-0 place-items-center rounded-full transition-colors duration-500", i <= stepIdx ? "bg-ember text-white shadow-ember" : "bg-ink/5 text-ink-300")}>
                          {i === stepIdx && !finished && <span className="absolute inset-0 animate-ping2 rounded-full bg-ember/40" />}
                          <Icon className="relative h-4 w-4" />
                        </motion.div>
                        <div className={cn("h-1 flex-1 rounded-full", i === FLOW.length - 1 ? "bg-transparent" : "bg-ink/10")}>
                          {i < FLOW.length - 1 && <motion.div initial={false} animate={{ width: i < stepIdx ? "100%" : "0%" }} transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }} className="h-full rounded-full bg-ember" />}
                        </div>
                      </div>
                      <span className="mt-2 text-[11px] font-medium leading-tight sm:text-xs">{label}</span>
                      {at && i <= stepIdx && <span className="mt-0.5 text-[10px] text-fg-subtle">{timeOnly(at)}</span>}
                    </li>
                  );
                })}
              </ol>
            )}

            {o.call?.confirmed && o.status === "pending_payment" && (
              <p className="mt-6 flex items-center gap-2 text-sm text-emerald-700"><PhoneCall className="h-4 w-4" /> Trey has confirmed your order by phone.</p>
            )}

            {o.status === "pending_payment" && (
              <div className="mt-6 flex flex-col items-start justify-between gap-3 rounded-2xl bg-amber-50 p-4 sm:flex-row sm:items-center">
                <p className="text-sm text-amber-900">
                  {o.payment?.claimed ? "Thanks; Trey is checking your payment now. This page will update the moment it's confirmed." : `Waiting for your payment of ${money(o.total)}${o.payment?.method === "bank" ? " by bank transfer" : " by mobile money"}.`}
                </p>
                <button onClick={() => setPay(true)} className="btn-ember h-10 px-4">{o.payment?.claimed ? "View payment details" : "Complete payment"}</button>
              </div>
            )}
          </div>

          <div className="grid gap-6 md:grid-cols-[1.15fr_1fr]">
            <div className="rounded-[2rem] bg-surface p-6">
              <ul className="divide-y divide-ink/5">
                {o.items.map((i, k) => (
                  <li key={k} className="flex items-center gap-4 py-3">
                    <div className="h-16 w-14 overflow-hidden rounded-xl">
                      <ProductVisual image={i.image} type={i.garment_type} color={i.color_hex ?? "#ddd"} alt={i.name} />
                    </div>
                    <div className="flex-1">
                      <p className="font-semibold">{i.name}</p>
                      <p className="text-xs text-ink-500">{sizeLabel(undefined, i.size)}{i.color && i.color !== "Service" ? ` · ${i.color}` : ""} · ×{i.quantity}</p>
                    </div>
                    <p className="font-semibold">{money(i.price * i.quantity)}</p>
                  </li>
                ))}
              </ul>
              <div className="mt-4 flex justify-between border-t border-ink/5 pt-4">
                <span className="text-ink-500">Total {o.delivery_fee ? `(incl. ${money(o.delivery_fee)} delivery)` : ""}</span>
                <span className="font-display text-2xl font-bold">{money(o.total)}</span>
              </div>
              <p className="mt-2 text-xs text-ink-500">Placed {dateTime(o.created_at)}</p>
            </div>

            <div className="rounded-[2rem] bg-surface p-6">
              <p className="font-semibold">Order updates</p>
              <ol className="mt-4 space-y-0">
                <AnimatePresence initial={false}>
                  {timeline.map((h, i) => (
                    <motion.li key={`${h.status}-${h.at}`} layout initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }} className="relative flex gap-3 pb-5 last:pb-0">
                      {i < timeline.length - 1 && <span className="absolute left-[5px] top-4 h-full w-px bg-line" />}
                      <span className={cn("relative mt-1.5 h-[11px] w-[11px] shrink-0 rounded-full ring-4 ring-surface", i === 0 ? STATUS_META[h.status].dot : "bg-line-strong")} />
                      <div className="min-w-0">
                        <p className={cn("text-sm", i === 0 ? "font-semibold" : "text-fg-muted")}>
                          {h.by === "customer" && h.note && h.note !== "Order placed" ? "You reported your payment" : CUSTOMER_COPY[h.status] ?? STATUS_META[h.status].label}
                        </p>
                        {h.note && h.by !== "customer" && h.note !== "Order placed" && <p className="text-xs text-fg-muted">“{h.note}”</p>}
                        <p className="text-[11px] text-fg-subtle">{dateTime(h.at)}</p>
                      </div>
                    </motion.li>
                  ))}
                </AnimatePresence>
              </ol>
            </div>
          </div>
        </motion.div>
      )}
      {pay && data && <PaymentModal order={data.order} payment={data.payment} phone={phone} onClose={() => { setPay(false); refresh(); }} />}
    </div>
  );
}

export default function TrackPage() {
  return (
    <Suspense fallback={null}>
      <TrackInner />
    </Suspense>
  );
}
