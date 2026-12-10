"use client";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import { Check, Landmark, Lock, MapPin, MessageCircle, Phone, Smartphone, Store, Truck, Loader2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { z } from "zod";
import { PaymentModal } from "@/components/store/PaymentModal";
import { ProductVisual } from "@/components/store/ProductVisual";
import { QtyStepper } from "@/components/ui/QtyStepper";
import { api, ApiError, getProduct, type OrderResponse } from "@/lib/api";
import { classifyShape, recommendSize } from "@/lib/fit";
import { cn, money, sizeLabel, uid } from "@/lib/format";
import { useStoreSettings } from "@/lib/hooks";
import { METHOD_LABEL, networkFromPhone, PAY_THEME } from "@/lib/payments";
import { FALLBACK_SETTINGS } from "@/lib/fallback";
import type { MomoNetwork, PayMethod } from "@/lib/types";
import { cartSubtotal, useAvatar, useCart, type CartLine } from "@/lib/store";

const REGIONS = ["Greater Accra", "Ashanti", "Central", "Eastern", "Western", "Western North", "Volta", "Oti", "Northern", "Savannah", "North East", "Upper East", "Upper West", "Bono", "Bono East", "Ahafo"];

const phoneRe = /^(?:\+?233|0)[235]\d{8}$/;
const schema = z
  .object({
    full_name: z.string().trim().min(2, "Enter your full name").max(80),
    phone: z.string().transform((v) => v.replace(/[\s-]/g, "")).refine((v) => phoneRe.test(v), "Enter a valid Ghana number, e.g. 0241234567"),
    same_contact: z.boolean(),
    contact_phone: z.string().transform((v) => v.replace(/[\s-]/g, "")),
    call_time: z.enum(["anytime", "morning", "afternoon", "evening"]),
    whatsapp: z.boolean(),
    email: z.union([z.literal(""), z.string().email("Enter a valid email")]),
    address: z.string().max(200),
    city: z.string().max(60),
    region: z.string().max(60),
    notes: z.string().max(400),
    delivery_method: z.enum(["delivery", "pickup"]),
  })
  .refine((d) => d.delivery_method === "pickup" || d.address.trim().length >= 4, { path: ["address"], message: "Enter a delivery address" })
  .refine((d) => d.same_contact || phoneRe.test(d.contact_phone), { path: ["contact_phone"], message: "Enter a valid number Trey can call, e.g. 0201234567" });

type Form = z.input<typeof schema>;
const OBJECT_ID = /^[a-f0-9]{24}$/;

/** Bring the shopper to the first field that needs attention: scroll, focus and a gentle shake. */
function revealFirstError() {
  requestAnimationFrame(() => {
    const el = document.querySelector<HTMLElement>('form [data-invalid="true"]');
    if (!el) return;
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    el.scrollIntoView({ block: "center", behavior: reduce ? "auto" : "smooth" });
    el.querySelector<HTMLElement>("input, select, textarea")?.focus({ preventScroll: true });
    el.classList.remove("sv-shake");
    void el.offsetWidth; // restart the animation
    el.classList.add("sv-shake");
    try { navigator.vibrate?.([8, 40, 8]); } catch {}
  });
}

function F({ label, error, children }: { label: string; error?: string; children: React.ReactNode }) {
  return (
    <label className="block" data-invalid={error ? "true" : undefined}>
      <span className="label">{label}</span>
      {children}
      {error && <span className="mt-1 block text-xs font-medium text-rose-600">{error}</span>}
    </label>
  );
}

export default function CheckoutPage() {
  const { lines, setQty, remove, clear } = useCart();
  const avatar = useAvatar((s) => s.avatar);
  const avatarSaved = useAvatar((s) => s.saved);
  const settings = useStoreSettings();
  const [mounted, setMounted] = useState(false);
  const [form, setForm] = useState<Form>({ full_name: "", phone: "", same_contact: true, contact_phone: "", call_time: "anytime", whatsapp: true, email: "", address: "", city: "Accra", region: "Greater Accra", notes: "", delivery_method: "delivery" });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [shareFit, setShareFit] = useState(true);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<(OrderResponse & { phone: string }) | null>(null);
  const honeypot = useRef<HTMLInputElement>(null);
  const idemKey = useRef<string>(uid());
  useEffect(() => setMounted(true), []);

  // ---- how to pay ----
  const opts = settings.payment_options ?? FALLBACK_SETTINGS.payment_options!;
  const methods: PayMethod[] = opts.methods.length ? opts.methods : ["momo"];
  const [payPick, setPayMethod] = useState<PayMethod>("momo");
  const payMethod: PayMethod = methods.includes(payPick) ? payPick : methods[0];
  const [network, setNetwork] = useState<MomoNetwork | null>(null);
  const [networkTouched, setNetworkTouched] = useState(false);
  // pre-select the network from the phone number until the shopper picks one themselves
  useEffect(() => {
    if (networkTouched) return;
    const n = networkFromPhone(form.phone);
    if (n) setNetwork(n);
  }, [form.phone, networkTouched]);

  const subtotal = cartSubtotal(lines);
  const delivery = form.delivery_method === "pickup" ? 0 : settings.free_delivery_threshold && subtotal >= settings.free_delivery_threshold ? 0 : settings.delivery_fee;
  const set = (k: keyof Form) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
    setForm((f) => ({ ...f, [k]: e.target.value }));
    if (errors[k]) setErrors((x) => ({ ...x, [k]: "" }));
  };

  /** Items added while offline carry local ids: map them to live product ids by slug. */
  async function resolveLines(ls: CartLine[]) {
    return Promise.all(
      ls.map(async (l) => {
        if (OBJECT_ID.test(l.productId)) return l;
        const live = await getProduct(l.slug);
        if (!live || live.offline || !OBJECT_ID.test(live.product.id)) throw new ApiError(0, `${l.name} isn't available right now. Please try again when you're back online.`);
        return { ...l, productId: live.product.id };
      })
    );
  }

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = schema.safeParse(form);
    if (!parsed.success) {
      const errs: Record<string, string> = {};
      parsed.error.issues.forEach((i) => (errs[String(i.path[0])] = i.message));
      setErrors(errs);
      revealFirstError();
      toast.error("Please check the highlighted fields");
      return;
    }
    if (!lines.length) return;
    setBusy(true);
    try {
      const resolved = await resolveLines(lines);
      const d = parsed.data;
      const body = {
        items: resolved.map((l) => ({ product_id: l.productId, size: l.size, color: l.color, quantity: l.quantity })),
        customer: {
          full_name: d.full_name, phone: d.phone, contact_phone: d.same_contact ? d.phone : d.contact_phone,
          call_time: d.call_time, whatsapp: d.whatsapp, email: d.email || null, address: d.address, city: d.city, region: d.region, notes: d.notes,
        },
        delivery_method: d.delivery_method,
        payment_method: payMethod,
        momo_network: payMethod === "momo" ? network : null,
        body_profile:
          shareFit && avatarSaved
            ? {
                height_cm: avatar.height_cm, bust_cm: avatar.bust_cm, waist_cm: avatar.waist_cm, hips_cm: avatar.hips_cm,
                shape: classifyShape(avatar.bust_cm, avatar.waist_cm, avatar.hips_cm),
                recommended_size: recommendSize(avatar, ["XS", "S", "M", "L", "XL", "XXL"], "tshirt", "regular"),
              }
            : null,
        website: honeypot.current?.value ?? "",
      };
      const res = await api<OrderResponse>("/api/orders", { method: "POST", body: JSON.stringify(body), headers: { "Idempotency-Key": idemKey.current } });
      try {
        sessionStorage.setItem("trey-last-order", JSON.stringify({ ref: res.order.reference, phone: d.phone }));
      } catch {}
      setResult({ ...res, phone: d.phone });
      clear();
      idemKey.current = uid();
    } catch (err) {
      // Show field problems next to their inputs; never show raw validator text for fields the shopper can't see.
      const SHOWN = new Set(["full_name", "phone", "contact_phone", "address", "city", "region", "landmark", "email", "notes"]);
      let shownField = false;
      if (err instanceof ApiError && err.errors) {
        const errs: Record<string, string> = {};
        err.errors.forEach((x) => {
          const k = x.field.split(".").pop() || x.field;
          if (SHOWN.has(k)) { errs[k] = x.message; shownField = true; }
        });
        setErrors(errs);
        if (shownField) revealFirstError();
      }
      const msg =
        !(err instanceof ApiError) ? "We couldn't reach the shop. Check your connection and try again."
        : err.status === 429 ? "Too many attempts. Please wait a minute and try again."
        : err.status >= 500 ? "Something went wrong on our side. Please try again in a moment."
        : shownField ? "Please check the highlighted details."
        : err.status === 422 && !err.errors?.length ? err.message
        : err.status === 422 ? "We couldn't place your order. Please refresh the page and try again."
        : err.message;
      toast.error(msg);
    } finally {
      setBusy(false);
    }
  };

  if (!mounted) return <div className="container pt-10"><div className="skeleton h-96" /></div>;

  if (!lines.length && !result)
    return (
      <div className="container pt-20 text-center">
        <p className="font-display text-3xl font-bold">Your bag is empty</p>
        <Link href="/shop" className="btn-ember mt-6">Shop the collection</Link>
      </div>
    );

  return (
    <div className="container pt-6">
      <h1 className="font-display text-4xl font-bold tracking-tight md:text-5xl">Checkout</h1>
      <form onSubmit={submit} noValidate className="mt-8 grid gap-8 lg:grid-cols-[1.3fr_1fr]">
        <div className="space-y-6">
          <section className="rounded-[2rem] bg-surface p-5 md:p-7">
            <p className="font-display text-xl font-bold">Your details</p>
            <div className="mt-5 grid gap-4 sm:grid-cols-2">
              <F error={errors.full_name} label="Full name">
                <input value={form.full_name} onChange={set("full_name")} autoComplete="name" maxLength={80} className={cn("field", errors.full_name && "border-rose-400")} />
              </F>
              <F error={errors.phone} label="Phone number">
                <input value={form.phone} onChange={set("phone")} autoComplete="tel" inputMode="tel" maxLength={16} placeholder="024 123 4567" className={cn("field", errors.phone && "border-rose-400")} />
              </F>
              <div className="rounded-2xl border border-line bg-canvas/60 p-4 sm:col-span-2">
                <div className="flex items-start gap-3">
                  <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-ember-50 text-ember"><Phone className="h-4 w-4" /></span>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold">Call number</p>
                    <p className="text-xs text-fg-muted">Trey will call this number to confirm your order and arrange delivery.</p>
                  </div>
                </div>
                <label className="mt-3 flex cursor-pointer items-center gap-2.5 text-sm">
                  <input type="checkbox" checked={form.same_contact} onChange={(e) => setForm((f) => ({ ...f, same_contact: e.target.checked }))} className="h-4 w-4 accent-[#ff5a1f]" />
                  Same as my phone number above
                </label>
                <AnimatePresence initial={false}>
                  {!form.same_contact && (
                    <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }} className="overflow-hidden">
                      <div className="pt-3">
                        <F error={errors.contact_phone} label="Personal / call number">
                          <input value={form.contact_phone} onChange={set("contact_phone")} autoComplete="tel-national" inputMode="tel" maxLength={16} placeholder="020 123 4567" className={cn("field", errors.contact_phone && "border-rose-400")} />
                        </F>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
                <div className="mt-3 grid gap-3 sm:grid-cols-2">
                  <F label="Best time to call">
                    <select value={form.call_time} onChange={set("call_time")} className="field">
                      <option value="anytime">Anytime</option>
                      <option value="morning">Morning (8am to 12pm)</option>
                      <option value="afternoon">Afternoon (12pm to 4pm)</option>
                      <option value="evening">Evening (4pm to 8pm)</option>
                    </select>
                  </F>
                  <label className="flex cursor-pointer items-center gap-2.5 self-end rounded-2xl border border-line bg-surface px-4 py-3 text-sm">
                    <input type="checkbox" checked={form.whatsapp} onChange={(e) => setForm((f) => ({ ...f, whatsapp: e.target.checked }))} className="h-4 w-4 accent-[#25d366]" />
                    <MessageCircle className="h-4 w-4 text-[#25d366]" /> Also reachable on WhatsApp
                  </label>
                </div>
              </div>
              <div className="sm:col-span-2">
                <F error={errors.email} label="Email (optional)">
                  <input value={form.email} onChange={set("email")} type="email" autoComplete="email" maxLength={120} className={cn("field", errors.email && "border-rose-400")} />
                </F>
              </div>
            </div>
            {/* honeypot – invisible to humans */}
            <div aria-hidden="true" className="pointer-events-none absolute h-px w-px overflow-hidden opacity-0" style={{ clip: "rect(0 0 0 0)" }}>
              <input ref={honeypot} name="trey_hp_ref" type="text" tabIndex={-1} autoComplete="off" data-lpignore="true" data-1p-ignore="true" data-bwignore="true" data-form-type="other" />
            </div>
          </section>

          <section className="rounded-[2rem] bg-surface p-5 md:p-7">
            <p className="font-display text-xl font-bold">How would you like it?</p>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              {([
                ["delivery", Truck, "Deliver to me", delivery === 0 && form.delivery_method === "delivery" ? "Free" : money(settings.delivery_fee)],
                ["pickup", Store, "Pick up", settings.pickup_address || "Free"],
              ] as const).map(([v, Icon, t, sub]) => (
                <button type="button" key={v} onClick={() => setForm((f) => ({ ...f, delivery_method: v }))} className={cn("flex items-center gap-3 rounded-2xl border-2 p-4 text-left transition", form.delivery_method === v ? "border-ember bg-ember-50" : "border-ink/10 hover:border-ink/30")}>
                  <Icon className={cn("h-6 w-6", form.delivery_method === v ? "text-ember" : "text-ink-300")} />
                  <span>
                    <span className="block font-semibold">{t}</span>
                    <span className="text-xs text-ink-500">{sub}</span>
                  </span>
                </button>
              ))}
            </div>
            {form.delivery_method === "delivery" && (
              <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} className="mt-5 grid gap-4 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <F error={errors.address} label="Delivery address / landmark">
                    <div className="relative">
                      <MapPin className="absolute left-4 top-3.5 h-4 w-4 text-ink-300" />
                      <input value={form.address} onChange={set("address")} autoComplete="street-address" maxLength={200} className={cn("field pl-10", errors.address && "border-rose-400")} placeholder="House no., street, GPS address or landmark" />
                    </div>
                  </F>
                </div>
                <F error={errors.city} label="Town / city">
                  <input value={form.city} onChange={set("city")} maxLength={60} className="field" />
                </F>
                <F error={errors.region} label="Region">
                  <select value={form.region} onChange={set("region")} className="field">
                    {REGIONS.map((r) => <option key={r}>{r}</option>)}
                  </select>
                </F>
              </motion.div>
            )}
            <div className="mt-4">
              <F error={errors.notes} label="Note for Trey (optional)">
                <textarea value={form.notes} onChange={set("notes")} rows={2} maxLength={400} className="field resize-none" placeholder="Preferred delivery time, gift note…" />
              </F>
            </div>
            {avatarSaved && (
              <label className="mt-4 flex cursor-pointer items-start gap-3 rounded-2xl bg-bone p-4 text-sm">
                <input type="checkbox" checked={shareFit} onChange={(e) => setShareFit(e.target.checked)} className="mt-0.5 h-4 w-4 accent-[#ff5a1f]" />
                <span>Share my saved measurements with Trey so he can double-check my sizes ({avatar.height_cm} cm · {classifyShape(avatar.bust_cm, avatar.waist_cm, avatar.hips_cm)}).</span>
              </label>
            )}
          </section>

          <section className="rounded-[2rem] bg-surface p-5 md:p-7" data-invalid={errors.payment ? "true" : undefined}>
            <p className="font-display text-xl font-bold">How would you like to pay?</p>
            <p className="mt-1 text-sm text-fg-muted">You’ll see the exact details to pay to after you place your order. Nothing is charged automatically.</p>
            <div className={cn("mt-4 grid gap-3", methods.length > 1 && "sm:grid-cols-2")} role="radiogroup" aria-label="Payment method">
              {methods.map((m) => {
                const on = payMethod === m;
                const Icon = m === "momo" ? Smartphone : Landmark;
                const sub = m === "momo" ? "MTN, Telecel or AT, from any network" : (opts.bank?.bank_name ? `Transfer to Trey’s ${opts.bank.bank_name} account` : "Transfer from any bank");
                return (
                  <button type="button" role="radio" aria-checked={on} key={m} onClick={() => setPayMethod(m)} className={cn("relative flex items-center gap-3 rounded-2xl border-2 p-4 text-left transition active:scale-[.99]", on ? "border-ember bg-ember-50/60" : "border-line hover:border-line-strong")}>
                    <Icon className={cn("h-6 w-6 shrink-0", on ? "text-ember" : "text-ink-300")} />
                    <span className="min-w-0">
                      <span className="block font-semibold">{METHOD_LABEL[m]}</span>
                      <span className="text-xs text-ink-500">{sub}</span>
                    </span>
                    {on && <motion.span layoutId="pay-check" className="absolute right-3 top-3 grid h-5 w-5 place-items-center rounded-full bg-ember text-white"><Check className="h-3 w-3" /></motion.span>}
                  </button>
                );
              })}
            </div>
            <AnimatePresence initial={false}>
              {payMethod === "momo" && (
                <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }} className="overflow-hidden">
                  <div className="pt-4">
                    <span className="label">Which network will you pay from?</span>
                    <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Mobile money network">
                      {opts.momo.networks.map((n) => {
                        const t = PAY_THEME[n.id];
                        const on = network === n.id;
                        return (
                          <button type="button" role="radio" aria-checked={on} key={n.id} onClick={() => { setNetwork(n.id); setNetworkTouched(true); }} className={cn("pill h-11 gap-2 pl-1.5", on && "border-ember ring-2 ring-ember/25")}>
                            <span className="grid h-8 min-w-8 place-items-center rounded-full px-1.5 text-[10px] font-black" style={{ background: t.bg, color: t.ink }}>{t.short}</span>
                            {n.label}
                          </button>
                        );
                      })}
                    </div>
                    {network && !networkTouched && networkFromPhone(form.phone) === network && (
                      <p className="mt-2 text-xs text-fg-muted">Picked from your phone number. Tap another if you’ll pay from a different line.</p>
                    )}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </section>
        </div>

        <aside className="lg:sticky lg:top-36 lg:self-start">
          <div className="glass glass-sheen rounded-[2rem] p-5 md:p-6">
            <p className="font-display text-xl font-bold">Order summary</p>
            <ul className="mt-4 max-h-80 space-y-3 overflow-y-auto pr-1">
              {lines.map((l) => (
                <li key={l.key} className="flex gap-3">
                  <div className="h-20 w-16 shrink-0 overflow-hidden rounded-xl bg-surface">
                    <ProductVisual image={l.image} type={l.garmentType} color={l.colorHex ?? "#ddd"} alt={l.name} />
                  </div>
                  <div className="flex min-w-0 flex-1 flex-col">
                    <p className="truncate text-sm font-semibold">{l.name}</p>
                    <p className="text-xs text-ink-500">{l.category === "installations" ? "Installation" : sizeLabel(l.category, l.size)}{l.color && l.category !== "installations" ? ` · ${l.color}` : ""}</p>
                    <div className="mt-auto flex items-center justify-between">
                      <QtyStepper small value={l.quantity} onChange={(q) => setQty(l.key, q)} />
                      <button type="button" onClick={() => remove(l.key)} className="text-xs text-ink-300 hover:text-rose-500">Remove</button>
                    </div>
                  </div>
                  <p className="text-sm font-bold">{money(l.price * l.quantity)}</p>
                </li>
              ))}
            </ul>
            <dl className="mt-5 space-y-2 border-t border-ink/10 pt-4 text-sm">
              <div className="flex justify-between"><dt className="text-ink-500">Subtotal</dt><dd className="font-semibold">{money(subtotal)}</dd></div>
              <div className="flex justify-between"><dt className="text-ink-500">Delivery</dt><dd className="font-semibold">{delivery ? money(delivery) : "Free"}</dd></div>
              <div className="flex items-baseline justify-between pt-2"><dt className="font-semibold">Total</dt><dd className="font-display text-3xl font-bold">{money(subtotal + delivery)}</dd></div>
            </dl>
            <button disabled={busy || !lines.length} aria-busy={busy} className="btn-ember mt-5 w-full">
              {busy ? <><Loader2 className="h-4 w-4 animate-spin" /> Placing your order…</> : "Proceed to make payment"}
            </button>
            <p className="mt-3 flex items-center justify-center gap-1.5 text-xs text-ink-500">
              <Lock className="h-3.5 w-3.5" /> Prices are verified on our server. You’ll pay {payMethod === "bank" ? "by bank transfer" : "by mobile money"} next.
            </p>
          </div>
        </aside>
      </form>

      {result && <PaymentModal order={result.order} payment={result.payment} phone={result.phone} onClose={() => (window.location.href = `/track?ref=${result.order.reference}&phone=${encodeURIComponent(result.phone)}`)} />}
    </div>
  );
}
