"use client";
import { AnimatePresence, motion } from "framer-motion";
import { CheckCircle2, Download, MessageCircle, Phone, Search, Trash2 } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { ADMIN_EVENT, useAdminApi } from "@/components/admin/adminApi";
import { Confirm, Modal, StatusBadge } from "@/components/admin/ui";
import { ProductVisual } from "@/components/store/ProductVisual";
import { API_URL, ApiError } from "@/lib/api";
import { cn, dateTime, money, STATUS_META, timeAgo } from "@/lib/format";
import { useDebounced } from "@/lib/hooks";
import { useAdmin } from "@/lib/store";
import type { Order, OrderStatus, Paged } from "@/lib/types";

const NEXT: Record<OrderStatus, OrderStatus[]> = {
  pending_payment: ["payment_confirmed", "cancelled"],
  payment_confirmed: ["processing", "shipped", "pending_payment", "cancelled"],
  processing: ["shipped", "cancelled"],
  shipped: ["delivered"],
  delivered: [],
  cancelled: ["pending_payment"],
};
const ACTION_LABEL: Record<string, string> = {
  payment_confirmed: "Confirm payment received",
  processing: "Start processing",
  shipped: "Mark as shipped",
  delivered: "Mark as delivered",
  cancelled: "Cancel order",
  pending_payment: "Revert to pending",
};


const NET_LABEL: Record<string, string> = { MTN: "MTN MoMo", Telecel: "Telecel Cash", AirtelTigo: "AT Money" };
/** "Bank transfer" or "Mobile money · Telecel Cash" for the order panel. */
function payLabel(p: Order["payment"]) {
  if (p.method === "bank") return "Bank transfer";
  const n = p.payer_network ? NET_LABEL[p.payer_network] : null;
  return n ? `Mobile money · ${n}` : "Mobile money";
}

function OrderDetail({ order, onChange }: { order: Order; onChange: (o: Order) => void }) {
  const call = useAdminApi();
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const c = order.customer;
  const callNo = c.contact_phone || c.phone || "";
  const wa = callNo ? `https://wa.me/233${callNo.slice(1)}?text=${encodeURIComponent(`Hello ${c.full_name}, this is Trey Wardrobe about your order ${order.reference}.`)}` : "";
  const called = !!order.call?.confirmed;
  const CALL_TIME: Record<string, string> = { anytime: "Anytime", morning: "Morning (8am to 12pm)", afternoon: "Afternoon (12pm to 4pm)", evening: "Evening (4pm to 8pm)" };

  const markCalled = async (confirmed: boolean) => {
    setBusy("call");
    try {
      const o = await call<Order>(`/api/admin/orders/${order.id}/call`, { method: "PATCH", body: JSON.stringify({ confirmed, note }) });
      onChange(o);
      setNote("");
      toast.success(confirmed ? "Marked as confirmed by phone" : "Phone confirmation reset");
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : "Update failed");
    } finally {
      setBusy(null);
    }
  };

  const move = async (status: OrderStatus) => {
    setBusy(status);
    try {
      const o = await call<Order>(`/api/admin/orders/${order.id}/status`, { method: "PATCH", body: JSON.stringify({ status, note }) });
      onChange(o);
      setNote("");
      toast.success(`Order marked ${STATUS_META[status].label.toLowerCase()}`);
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : "Update failed");
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="grid gap-5 md:grid-cols-[1.2fr_1fr]">
      <div className="space-y-4">
        <div className="rounded-3xl bg-surface p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="font-mono text-sm font-semibold">{order.reference}</p>
            <StatusBadge status={order.status} />
          </div>
          {order.flags?.includes("possible_bot") && (
            <p className="mt-2 rounded-xl bg-amber-50 px-3 py-2 text-xs font-medium text-amber-800">
              A hidden anti-spam field was filled in. It is usually browser autofill, but confirm on the call before sending.
            </p>
          )}
          {(order.alerts?.email === "failed" || order.alerts?.sms === "failed") && (
            <p className="mt-2 rounded-xl bg-rose-50 px-3 py-2 text-xs font-medium text-rose-800 dark:bg-rose-500/10 dark:text-rose-200">
              {order.alerts.email === "failed" ? `Order email not delivered: ${order.alerts.email_error ?? "unknown error"}` : `Order SMS not delivered: ${order.alerts.sms_error ?? "unknown error"}`}
            </p>
          )}
          <ul className="mt-3 divide-y divide-ink/5">
            {order.items.map((i, k) => (
              <li key={k} className="flex items-center gap-3 py-2.5">
                <div className="h-14 w-12 overflow-hidden rounded-xl"><ProductVisual image={i.image} type={i.garment_type} color={i.color_hex ?? "#ddd"} alt={i.name} /></div>
                <div className="flex-1 text-sm">
                  <p className="font-semibold">{i.name}</p>
                  <p className="text-xs text-ink-500">Size {i.size}{i.color ? ` · ${i.color}` : ""} · ×{i.quantity}</p>
                </div>
                <p className="text-sm font-semibold">{money(i.price * i.quantity)}</p>
              </li>
            ))}
          </ul>
          <dl className="mt-3 space-y-1 border-t border-ink/5 pt-3 text-sm">
            <div className="flex justify-between"><dt className="text-ink-500">Subtotal</dt><dd>{money(order.subtotal)}</dd></div>
            <div className="flex justify-between"><dt className="text-ink-500">Delivery ({order.delivery_method})</dt><dd>{money(order.delivery_fee)}</dd></div>
            <div className="flex justify-between text-base font-bold"><dt>Total to receive</dt><dd>{money(order.total)}</dd></div>
          </dl>
        </div>

        <div className={cn("rounded-3xl p-4", order.payment.claimed ? "bg-emerald-50" : "bg-amber-50")}>
          <p className="text-sm font-semibold">{payLabel(order.payment)}</p>
          {order.payment.claimed ? (
            <div className="mt-2 space-y-1 text-sm">
              {order.payment.method === "bank" ? (
                <p>Customer reports a transfer from <b>{order.payment.payer_name || "name not given"}</b></p>
              ) : (
                <p>Customer reports paying from <b className="font-mono">{order.payment.payer_number}</b></p>
              )}
              <p>{order.payment.method === "bank" ? "Transfer reference" : "Transaction ID"}: <b className="font-mono">{order.payment.transaction_id || "not provided"}</b></p>
              <p className="text-xs text-ink-500">Reported {dateTime(order.payment.claimed_at)}; check your {order.payment.method === "bank" ? "bank statement" : "mobile money statement"} for {money(order.total)} with reference {order.reference}.</p>
            </div>
          ) : (
            <p className="mt-1 text-sm text-ink-700">Not yet reported by the customer. Expect {money(order.total)} with reference <b>{order.reference}</b>.</p>
          )}
          {order.payment.confirmed_at && <p className="mt-2 flex items-center gap-1 text-xs text-emerald-700"><CheckCircle2 className="h-3.5 w-3.5" /> Confirmed {dateTime(order.payment.confirmed_at)} by {order.payment.confirmed_by}</p>}
        </div>

        <div className="rounded-3xl bg-surface p-4">
          <p className="text-sm font-semibold">Timeline</p>
          <ol className="mt-3 space-y-3 border-l-2 border-ink/10 pl-4">
            {[...order.history].reverse().map((h, i) => (
              <li key={i} className="relative text-sm">
                <span className={cn("absolute -left-[22px] top-1 h-3 w-3 rounded-full ring-4 ring-surface", STATUS_META[h.status]?.dot)} />
                <p className="font-medium">{h.note || STATUS_META[h.status]?.label}</p>
                <p className="text-xs text-ink-500">{dateTime(h.at)} · {h.by}</p>
              </li>
            ))}
          </ol>
        </div>
      </div>

      <div className="space-y-4">
        <div className={cn("rounded-3xl border p-4 text-sm", called ? "border-emerald-200 bg-emerald-50" : "border-ember/30 bg-ember-50")}>
          <div className="flex items-center justify-between gap-2">
            <p className="flex items-center gap-2 font-semibold"><Phone className="h-4 w-4" /> Call to confirm</p>
            {called ? <span className="rounded-full bg-emerald-500 px-2 py-0.5 text-[11px] font-bold text-white">Confirmed</span> : <span className="rounded-full bg-ember px-2 py-0.5 text-[11px] font-bold text-white">To call</span>}
          </div>
          <a href={`tel:${callNo}`} className="mt-2 block font-mono text-2xl font-bold tracking-wide hover:text-ember">{callNo}</a>
          <p className="text-xs text-fg-muted">Best time: {CALL_TIME[c.call_time ?? "anytime"]}{c.whatsapp ? " · OK on WhatsApp" : ""}</p>
          <div className="mt-3 grid grid-cols-2 gap-2">
            <a href={`tel:${callNo}`} className="btn-primary h-10 px-3"><Phone className="h-4 w-4" /> Call now</a>
            {wa && <a href={wa} target="_blank" rel="noopener noreferrer" className="btn h-10 bg-[#25d366] px-3 text-white hover:bg-[#1fbe5a]"><MessageCircle className="h-4 w-4" /> WhatsApp</a>}
          </div>
          <button disabled={busy === "call"} onClick={() => markCalled(!called)} className={cn("btn mt-2 h-10 w-full", called ? "border border-line bg-surface text-fg" : "bg-emerald-600 text-white hover:bg-emerald-700")}>
            {busy === "call" ? "Saving…" : called ? "Undo phone confirmation" : <><CheckCircle2 className="h-4 w-4" /> Mark as confirmed by phone</>}
          </button>
          {called && order.call?.at && <p className="mt-2 text-[11px] text-fg-muted">Confirmed {dateTime(order.call.at)} by {order.call.by}</p>}
        </div>
        <div className="rounded-3xl bg-surface p-4 text-sm">
          <p className="font-semibold">Customer</p>
          <p className="mt-2 text-base font-bold">{c.full_name}</p>
          <p className="text-xs text-fg-muted">Phone</p>
          <p className="font-mono">{c.phone}</p>
          {c.email && <p>{c.email}</p>}
          {order.delivery_method === "delivery" ? (
            <p className="mt-2 text-ink-700">{[c.address, c.city, c.region].filter(Boolean).join(", ")}</p>
          ) : (
            <p className="mt-2 font-medium text-ember">Customer will pick up</p>
          )}
          {c.notes && <p className="mt-2 rounded-xl bg-bone p-2 italic">“{c.notes}”</p>}
        </div>
        {order.body_profile && (
          <div className="rounded-3xl bg-surface p-4 text-sm">
            <p className="font-semibold">Customer measurements</p>
            <p className="mt-1 text-ink-700">
              {order.body_profile.height_cm} cm · bust {order.body_profile.bust_cm} · waist {order.body_profile.waist_cm} · hips {order.body_profile.hips_cm}
            </p>
            <p className="text-ink-500">{order.body_profile.shape}{order.body_profile.recommended_size ? ` · usually ${order.body_profile.recommended_size}` : ""}</p>
          </div>
        )}
        {NEXT[order.status].length > 0 && (
          <div className="rounded-3xl bg-deep p-4 text-white">
            <p className="text-sm font-semibold">Update status</p>
            <input value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} placeholder="Optional note (e.g. rider name)" className="mt-3 w-full rounded-2xl border border-white/10 bg-white/10 px-3 py-2.5 text-sm outline-none placeholder:text-white/30 focus:border-ember" />
            <div className="mt-3 flex flex-col gap-2">
              {NEXT[order.status].map((s) => (
                <button key={s} disabled={!!busy} onClick={() => move(s)} className={cn("btn h-11", s === "cancelled" || s === "pending_payment" ? "border border-white/15 text-white/80 hover:bg-white/10" : s === "payment_confirmed" ? "bg-emerald-500 text-white hover:bg-emerald-600" : "bg-ember text-white hover:bg-ember-600")}>
                  {busy === s ? "Saving…" : ACTION_LABEL[s]}
                </button>
              ))}
            </div>
            {order.status === "pending_payment" && <p className="mt-2 text-[11px] text-white/40">Only confirm once the money is in your {order.payment.method === "bank" ? "bank account" : "mobile money wallet"}.</p>}
          </div>
        )}
      </div>
    </div>
  );
}

function OrdersInner() {
  const call = useAdminApi();
  const token = useAdmin((s) => s.token);
  const params = useSearchParams();
  const router = useRouter();
  const [status, setStatus] = useState(params.get("status") ?? "");
  const [q, setQ] = useState("");
  const dq = useDebounced(q, 300);
  const [page, setPage] = useState(1);
  const [data, setData] = useState<Paged<Order> | null>(null);
  const [open, setOpen] = useState<Order | null>(null);
  const [fresh, setFresh] = useState<Set<string>>(new Set());
  const [del, setDel] = useState<Order | null>(null);

  const load = useCallback(() => {
    const s = new URLSearchParams({ page: String(page), limit: "20" });
    if (status === "to_call") s.set("to_call", "true");
    else if (status) s.set("status", status);
    if (dq.trim()) s.set("q", dq.trim().slice(0, 60));
    return call<Paged<Order>>(`/api/admin/orders?${s}`).then(setData).catch(() => {});
  }, [call, page, status, dq]);

  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    const h = (e: Event) => {
      const ev = (e as CustomEvent).detail;
      if (!ev?.event?.startsWith("order.")) return;
      if (ev.event === "order.created") setFresh((f) => new Set(f).add(ev.data.id));
      setOpen((o) => (o && ev.data?.id === o.id ? ev.data : o));
      load();
    };
    window.addEventListener(ADMIN_EVENT, h);
    return () => window.removeEventListener(ADMIN_EVENT, h);
  }, [load]);
  useEffect(() => {
    const id = params.get("open");
    if (id && /^[a-f0-9]{24}$/.test(id)) call<Order>(`/api/admin/orders/${id}`).then(setOpen).catch(() => {});
  }, [params, call]);

  const exportCsv = async () => {
    try {
      const res = await fetch(`${API_URL}/api/admin/orders/export.csv${status ? `?status=${status}` : ""}`, { headers: { Authorization: `Bearer ${token}` } });
      if (!res.ok) throw new Error();
      const url = URL.createObjectURL(await res.blob());
      const a = document.createElement("a");
      a.href = url;
      a.download = `trey-orders-${new Date().toISOString().slice(0, 10)}.csv`;
      a.click();
      URL.revokeObjectURL(url);
    } catch {
      toast.error("Export failed");
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl font-bold tracking-tight md:text-4xl">Orders</h1>
          <p className="text-sm text-ink-500">New orders appear here instantly: even before payment.</p>
        </div>
        <button onClick={exportCsv} className="btn-ghost h-10 px-4"><Download className="h-4 w-4" /> Export CSV</button>
      </div>

      <div className="flex flex-col gap-3 md:flex-row md:items-center">
        <div className="relative flex-1">
          <Search className="absolute left-4 top-3.5 h-4 w-4 text-ink-300" />
          <input value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} maxLength={60} placeholder="Search reference, name, phone or payment ref" className="field pl-10" />
        </div>
        <div className="no-scrollbar flex gap-2 overflow-x-auto">
          {["", "to_call", "pending_payment", "payment_confirmed", "processing", "shipped", "delivered", "cancelled"].map((s) => (
            <button key={s || "all"} onClick={() => { setStatus(s); setPage(1); router.replace(s ? `/admin/orders?status=${s}` : "/admin/orders"); }} className={cn("pill h-9 shrink-0", status === s && "pill-active")}>
              {s === "to_call" ? "To call" : s ? STATUS_META[s].label : "All"}
            </button>
          ))}
        </div>
      </div>

      <div className="admin-card !p-0 overflow-hidden">
        <div className="hidden grid-cols-[1.1fr_1.4fr_1fr_.9fr_.8fr] gap-4 border-b border-ink/5 px-5 py-3 text-xs font-semibold uppercase tracking-wider text-ink-500 md:grid">
          <span>Order</span><span>Customer</span><span>Status</span><span>Payment</span><span className="text-right">Total</span>
        </div>
        {!data && Array.from({ length: 6 }).map((_, i) => <div key={i} className="skeleton m-3 h-14" />)}
        {data?.items.length === 0 && <p className="p-10 text-center text-sm text-ink-500">No orders match.</p>}
        <AnimatePresence initial={false}>
          {data?.items.map((o) => (
            <motion.button
              layout
              key={o.id}
              initial={{ opacity: 0, backgroundColor: "#fff3ec" }}
              animate={{ opacity: 1, backgroundColor: fresh.has(o.id) ? "#fff3ec" : "#ffffff" }}
              onClick={() => { setOpen(o); setFresh((f) => { const n = new Set(f); n.delete(o.id); return n; }); }}
              className="grid w-full grid-cols-2 gap-2 border-b border-ink/5 px-5 py-4 text-left transition hover:!bg-ink/[.02] md:grid-cols-[1.1fr_1.4fr_1fr_.9fr_.8fr] md:items-center md:gap-4"
            >
              <div>
                <p className="font-mono text-sm font-semibold">{o.reference}</p>
                <p className="text-xs text-ink-500">{timeAgo(o.created_at)} · {o.items.reduce((a, i) => a + i.quantity, 0)} items</p>
              </div>
              <div className="text-right md:text-left">
                <p className="truncate text-sm font-semibold">{o.customer.full_name}</p>
                <p className="font-mono text-xs text-ink-500">{o.customer.phone}</p>
              </div>
              <div><StatusBadge status={o.status} /></div>
              <div className="text-right text-xs md:text-left">
                {o.status === "pending_payment" ? (o.payment.claimed ? <span className="font-semibold text-emerald-600">Customer says paid</span> : <span className="text-fg-muted">Not reported</span>) : <span className="text-fg-muted">MoMo</span>}
                <span className={cn("ml-2 inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 text-[10px] font-bold", o.call?.confirmed ? "bg-emerald-100 text-emerald-800" : !["cancelled", "delivered"].includes(o.status) ? "bg-ember-50 text-ember-700" : "hidden")}>
                  <Phone className="h-2.5 w-2.5" /> {o.call?.confirmed ? "Called" : "To call"}
                </span>
              </div>
              <p className="col-span-2 text-right font-display text-lg font-bold md:col-span-1">{money(o.total)}</p>
            </motion.button>
          ))}
        </AnimatePresence>
      </div>

      {data && data.pages > 1 && (
        <div className="flex justify-center gap-2">
          <button disabled={page <= 1} onClick={() => setPage((p) => p - 1)} className="pill">Previous</button>
          <span className="pill">{page} / {data.pages}</span>
          <button disabled={page >= data.pages} onClick={() => setPage((p) => p + 1)} className="pill">Next</button>
        </div>
      )}

      <Modal open={!!open} onClose={() => { setOpen(null); if (params.get("open")) router.replace("/admin/orders"); }} title={open ? `Order from ${open.customer.full_name}` : ""} wide>
        {open && (
          <>
            <OrderDetail order={open} onChange={(o) => { setOpen(o); load(); }} />
            {["cancelled", "delivered"].includes(open.status) && (
              <button onClick={() => setDel(open)} className="mt-5 flex items-center gap-2 text-sm font-semibold text-rose-600"><Trash2 className="h-4 w-4" /> Delete this order permanently</button>
            )}
          </>
        )}
      </Modal>
      <Confirm
        open={!!del}
        title="Delete order?"
        body={`Order ${del?.reference} will be permanently removed from your records.`}
        onClose={() => setDel(null)}
        onConfirm={async () => {
          if (!del) return;
          try {
            await call(`/api/admin/orders/${del.id}`, { method: "DELETE" });
            toast.success("Order deleted");
            setDel(null);
            setOpen(null);
            load();
          } catch (e) {
            toast.error(e instanceof ApiError ? e.message : "Delete failed");
          }
        }}
      />
    </div>
  );
}

export default function OrdersPage() {
  return (
    <Suspense fallback={null}>
      <OrdersInner />
    </Suspense>
  );
}
