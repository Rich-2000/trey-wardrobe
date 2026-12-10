"use client";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowLeftRight, Check, CheckCircle2, ChevronDown, Copy, Landmark, Loader2, Lock, Phone, X } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { api, ApiError, type OrderResponse } from "@/lib/api";
import { cn, money } from "@/lib/format";
import { METHOD_LABEL, PAY_THEME } from "@/lib/payments";
import type { MomoNetwork, Order, PaymentInstructions, PayMethod } from "@/lib/types";

const NETWORKS: MomoNetwork[] = ["MTN", "Telecel", "AirtelTigo"];

function CopyRow({ label, value, mono = true }: { label: string; value: string; mono?: boolean }) {
  const [done, setDone] = useState(false);
  return (
    <div className="flex items-center justify-between gap-3 px-3.5 py-2.5">
      <div className="min-w-0">
        <p className="text-[10.5px] font-semibold uppercase tracking-wider text-fg-muted">{label}</p>
        <p className={cn("break-all text-[15px] font-bold", mono && "font-mono tracking-wide")}>{value}</p>
      </div>
      <button
        type="button"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(value);
            setDone(true);
            try { navigator.vibrate?.(10); } catch {}
            setTimeout(() => setDone(false), 1600);
          } catch {
            toast.error("Copy failed; please copy manually");
          }
        }}
        className={cn("inline-flex h-8 shrink-0 items-center gap-1 rounded-full px-3 text-xs font-semibold transition active:scale-95", done ? "bg-emerald-500 text-white" : "bg-deep text-white hover:bg-ember")}
        aria-label={`Copy ${label}`}
      >
        <AnimatePresence mode="wait" initial={false}>
          <motion.span key={done ? "y" : "n"} initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.6, opacity: 0 }} transition={{ duration: 0.14 }} className="inline-flex items-center gap-1">
            {done ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
            {done ? "Copied" : "Copy"}
          </motion.span>
        </AnimatePresence>
      </button>
    </div>
  );
}

function Badge({ method, network }: { method: PayMethod | null; network?: MomoNetwork }) {
  const t = PAY_THEME[method === "bank" ? "bank" : network ?? "MTN"];
  return (
    <div className="grid h-10 min-w-10 shrink-0 place-items-center rounded-xl px-1.5 font-display text-[10px] font-black shadow ring-2 ring-white" style={{ background: t.bg, color: t.ink }}>
      {method === "bank" ? <Landmark className="h-5 w-5" /> : t.short}
    </div>
  );
}

/** After ordering: exactly where and how to pay, for mobile money (any network) or bank transfer. */
export function PaymentModal({ order, payment: initial, phone, onClose }: { order: Order; payment: PaymentInstructions; phone: string; onClose: () => void }) {
  const [payment, setPayment] = useState(initial);
  const [stage, setStage] = useState<"pay" | "switch" | "claim" | "done">(order.payment?.claimed ? "done" : "pay");
  const [payer, setPayer] = useState(phone);
  const [payerName, setPayerName] = useState(order.customer?.full_name ?? "");
  const [txn, setTxn] = useState("");
  const [busy, setBusy] = useState(false);
  const [stepsOpen, setStepsOpen] = useState(false);
  const isBank = payment.method === "bank";
  const theme = PAY_THEME[isBank ? "bank" : payment.network ?? "MTN"];
  const canSwitch = payment.available_methods?.length > 1 || !isBank;

  useEffect(() => {
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = "";
      window.removeEventListener("keydown", onKey);
    };
  }, [onClose]);

  const switchTo = async (method: PayMethod, network?: MomoNetwork) => {
    setBusy(true);
    try {
      const res = await api<OrderResponse>(`/api/orders/${order.reference}/payment-method`, {
        method: "POST",
        body: JSON.stringify({ phone, payment_method: method, momo_network: method === "momo" ? network : null }),
      });
      setPayment(res.payment);
      setStage("pay");
      setStepsOpen(false);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Could not switch, please try again");
    } finally {
      setBusy(false);
    }
  };

  const claim = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await api(`/api/orders/${order.reference}/payment-claim`, {
        method: "POST",
        body: JSON.stringify(
          isBank
            ? { phone, payer_name: payerName.trim(), transaction_id: txn.trim() }
            : { phone, payer_number: payer, transaction_id: txn.trim() }
        ),
      });
      try { navigator.vibrate?.([10, 50, 18]); } catch {}
      setStage("done");
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Could not submit, please try again");
    } finally {
      setBusy(false);
    }
  };

  const steps = (
    <ol className="space-y-1.5">
      {payment.steps.map((st, i) => (
        <motion.li key={`${payment.method}-${payment.network}-${i}`} initial={{ opacity: 0, x: -6 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: i * 0.035 }} className="flex gap-2.5 text-[13px] leading-snug">
          <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full text-[10px] font-bold" style={{ background: theme.bg, color: theme.ink }}>{i + 1}</span>
          <span className="pt-px">{st}</span>
        </motion.li>
      ))}
    </ol>
  );

  const to = payment.to ?? {};
  const dial = payment.dial_code ?? "";

  return (
    <AnimatePresence>
      <motion.div key="pay-backdrop" className="fixed inset-0 z-[80] bg-black/55 backdrop-blur-md" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} />
      <div key="pay-dialog" className="pointer-events-none fixed inset-0 z-[81] flex items-end justify-center sm:items-center sm:p-4">
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-label={payment.title || "Complete your payment"}
          initial={{ opacity: 0, y: 40, scale: 0.97 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ type: "spring", damping: 28, stiffness: 300 }}
          className={cn(
            "theme-light pointer-events-auto relative flex max-h-[88dvh] w-full flex-col overflow-hidden rounded-t-[1.75rem] bg-gradient-to-b text-fg shadow-2xl transition-[background] duration-500 sm:rounded-[1.75rem]",
            theme.sheet,
            stage === "pay" ? "max-w-[760px]" : "max-w-md"
          )}
        >
          {/* header */}
          <div className="flex shrink-0 items-center justify-between gap-3 px-4 pb-3 pt-4 sm:px-5">
            <div className="flex min-w-0 items-center gap-2.5">
              <AnimatePresence mode="wait" initial={false}>
                <motion.div key={`${payment.method}-${payment.network}`} initial={{ rotateY: 90, opacity: 0 }} animate={{ rotateY: 0, opacity: 1 }} exit={{ rotateY: -90, opacity: 0 }} transition={{ duration: 0.2 }}>
                  <Badge method={payment.method} network={payment.network} />
                </motion.div>
              </AnimatePresence>
              <div className="min-w-0">
                <p className="font-display text-lg font-bold leading-tight">{stage === "switch" ? "Pay another way" : payment.title || "Complete your payment"}</p>
                <p className="truncate text-[11px] text-fg-muted">Order {order.reference} · received by Trey ✓</p>
              </div>
            </div>
            <button onClick={onClose} className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-white/80 transition hover:rotate-90" aria-label="Close">
              <X className="h-4 w-4" />
            </button>
          </div>

          {stage === "pay" && (
            <>
              <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-3 sm:px-5">
                <div className="grid gap-3 sm:grid-cols-[1fr_1fr]">
                  <div className="space-y-3">
                    <div className="rounded-2xl bg-deep px-4 py-3.5 text-white">
                      <p className="text-[10.5px] uppercase tracking-[0.18em] text-white/50">Amount to send</p>
                      <p className="font-display text-3xl font-bold tabular-nums">{money(payment.amount)}</p>
                      <p className="mt-0.5 text-[11px] leading-snug text-white/60">Reserved for you · pending until Trey confirms payment</p>
                    </div>
                    <div className="divide-y divide-black/5 overflow-hidden rounded-2xl bg-white/75">
                      {isBank ? (
                        <>
                          <CopyRow label="Bank" value={to.bank_name ?? ""} mono={false} />
                          <CopyRow label="Account name" value={to.account_name ?? ""} mono={false} />
                          <CopyRow label="Account number" value={to.account_number ?? ""} />
                          {to.branch && <CopyRow label="Branch" value={to.branch} mono={false} />}
                        </>
                      ) : (
                        <>
                          <CopyRow label={`Trey’s ${to.network_label ?? "mobile money"} number`} value={to.number ?? payment.number ?? ""} />
                          <CopyRow label="Account name" value={to.name ?? payment.name ?? ""} mono={false} />
                        </>
                      )}
                      <CopyRow label={isBank ? "Reference (put in the narration)" : "Reference"} value={payment.reference} />
                    </div>
                  </div>
                  <div className="rounded-2xl bg-white/75 p-3.5">
                    {/* phones: steps fold away so the actions stay in view */}
                    <button type="button" onClick={() => setStepsOpen((o) => !o)} className="flex w-full items-center justify-between text-sm font-semibold sm:pointer-events-none" aria-expanded={stepsOpen}>
                      How to pay
                      <ChevronDown className={cn("h-4 w-4 transition-transform sm:hidden", stepsOpen && "rotate-180")} />
                    </button>
                    <div className="mt-2.5 hidden sm:block">{steps}</div>
                    <AnimatePresence initial={false}>
                      {stepsOpen && (
                        <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden sm:hidden">
                          <div className="pt-2.5">{steps}</div>
                        </motion.div>
                      )}
                    </AnimatePresence>
                    {payment.app_hint && <p className="mt-2.5 border-t border-black/5 pt-2 text-[11px] leading-snug text-fg-muted">{payment.app_hint}</p>}
                  </div>
                </div>
                {canSwitch && (
                  <button type="button" onClick={() => setStage("switch")} className="mx-auto mt-3 flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold text-fg-muted transition hover:bg-white/70 hover:text-fg">
                    <ArrowLeftRight className="h-3.5 w-3.5" /> Pay another way
                  </button>
                )}
              </div>
              {/* sticky actions */}
              <div className="shrink-0 border-t border-black/5 bg-white/60 px-4 pb-4 pt-3 backdrop-blur sm:px-5" style={{ paddingBottom: "max(1rem, env(safe-area-inset-bottom))" }}>
                <div className={cn("grid gap-2", !isBank && dial ? "grid-cols-2" : "grid-cols-1")}>
                  {!isBank && dial && (
                    <a href={`tel:${encodeURIComponent(dial)}`} className="btn-primary h-11">
                      <Phone className="h-4 w-4" /> Dial {dial}
                    </a>
                  )}
                  <button onClick={() => setStage("claim")} className="btn-ember h-11">I’ve paid</button>
                </div>
                <p className="mt-2 flex items-center justify-center gap-1.5 text-center text-[10.5px] text-fg-muted">
                  <Lock className="h-3.5 w-3.5 shrink-0" />
                  {isBank ? "Trey will never ask for your bank PIN, password or OTP." : "Never share your mobile money PIN with anyone, including Trey."}
                </p>
              </div>
            </>
          )}

          {stage === "switch" && (
            <div className="space-y-3 overflow-y-auto px-4 pb-4 sm:px-5" style={{ paddingBottom: "max(1rem, env(safe-area-inset-bottom))" }}>
              {payment.available_methods.includes("momo") && (
                <div className="rounded-2xl bg-white/75 p-3.5">
                  <p className="text-sm font-semibold">{METHOD_LABEL.momo}</p>
                  <p className="text-xs text-fg-muted">Pick the network you’ll pay from.</p>
                  <div className="mt-2.5 grid grid-cols-3 gap-2">
                    {NETWORKS.map((n) => {
                      const t = PAY_THEME[n];
                      const on = !isBank && payment.network === n;
                      return (
                        <button key={n} type="button" disabled={busy} onClick={() => switchTo("momo", n)} className={cn("flex flex-col items-center gap-1 rounded-2xl border-2 bg-white p-2.5 text-[11px] font-semibold transition active:scale-95 disabled:opacity-60", on ? "border-ember" : "border-transparent hover:border-line")}>
                          <span className="grid h-9 w-9 place-items-center rounded-full text-[10px] font-black" style={{ background: t.bg, color: t.ink }}>{t.short}</span>
                          {t.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
              {payment.available_methods.includes("bank") && (
                <button type="button" disabled={busy || isBank} onClick={() => switchTo("bank")} className={cn("flex w-full items-center gap-3 rounded-2xl border-2 bg-white/75 p-3.5 text-left transition active:scale-[.99] disabled:opacity-60", isBank ? "border-ember" : "border-transparent hover:border-line")}>
                  <span className="grid h-9 w-9 place-items-center rounded-full bg-deep text-white"><Landmark className="h-4 w-4" /></span>
                  <span><span className="block text-sm font-semibold">{METHOD_LABEL.bank}</span><span className="text-xs text-fg-muted">Pay into Trey’s bank account</span></span>
                </button>
              )}
              <button type="button" onClick={() => setStage("pay")} className="btn-ghost h-11 w-full">
                {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : "Back"}
              </button>
            </div>
          )}

          {stage === "claim" && (
            <form onSubmit={claim} className="space-y-3 overflow-y-auto px-4 pb-4 sm:px-5" style={{ paddingBottom: "max(1rem, env(safe-area-inset-bottom))" }}>
              <p className="text-sm text-fg-muted">
                {isBank ? "Tell us who the transfer came from so Trey can match it quickly." : "Tell us which number you paid from so Trey can match your payment quickly."}
              </p>
              {isBank ? (
                <label className="block">
                  <span className="label">Name on the account you paid from</span>
                  <input required={!txn.trim()} value={payerName} onChange={(e) => setPayerName(e.target.value)} maxLength={80} autoComplete="name" className="field h-11 py-0" placeholder="e.g. Ama Mensah" />
                </label>
              ) : (
                <label className="block">
                  <span className="label">Number you paid from</span>
                  <input required value={payer} onChange={(e) => setPayer(e.target.value)} inputMode="tel" maxLength={16} className="field h-11 py-0" placeholder="024 123 4567" />
                </label>
              )}
              <label className="block">
                <span className="label">{isBank ? "Transfer reference (optional)" : "Transaction ID (optional)"}</span>
                <input value={txn} onChange={(e) => setTxn(e.target.value)} maxLength={40} className="field h-11 py-0 font-mono" placeholder={isBank ? "From your receipt or bank app" : "From the confirmation SMS"} />
              </label>
              <div className="grid grid-cols-2 gap-2 pt-1">
                <button type="button" onClick={() => setStage("pay")} className="btn-ghost h-11">Back</button>
                <button disabled={busy} aria-busy={busy} className="btn-ember h-11">{busy ? <><Loader2 className="h-4 w-4 animate-spin" /> Sending…</> : "Confirm"}</button>
              </div>
            </form>
          )}

          {stage === "done" && (
            <div className="space-y-3 px-5 pb-5 text-center" style={{ paddingBottom: "max(1.25rem, env(safe-area-inset-bottom))" }}>
              <motion.div initial={{ scale: 0, rotate: -30 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: "spring", stiffness: 260, damping: 14 }} className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-emerald-500 text-white shadow-lg">
                <CheckCircle2 className="h-7 w-7" />
              </motion.div>
              <p className="font-display text-xl font-bold">Thank you!</p>
              <p className="text-sm text-fg-muted">
                Trey has your order <b className="text-fg">{order.reference}</b>. You’ll see it change to <b className="text-fg">Paid</b> on your tracking page once the payment is confirmed.
              </p>
              <Link href={`/track?ref=${order.reference}&phone=${encodeURIComponent(phone)}`} className="btn-primary h-11 w-full">Track my order</Link>
            </div>
          )}
        </motion.div>
      </div>
    </AnimatePresence>
  );
}
