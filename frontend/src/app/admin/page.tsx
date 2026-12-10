"use client";
import Link from "next/link";
import { motion } from "framer-motion";
import { AlertTriangle, Archive, ArrowRight, Clock, Package, Phone, Shirt, Wallet } from "lucide-react";
import { CountUp } from "@/components/ui/motion";
import { useCallback, useEffect, useState } from "react";
import { ADMIN_EVENT, useAdminApi } from "@/components/admin/adminApi";
import { Stat, StatusBadge } from "@/components/admin/ui";
import { money, moneyCompact, timeAgo } from "@/lib/format";
import type { Order } from "@/lib/types";

interface Stats {
  orders_by_status: Record<string, number>;
  total_orders: number;
  revenue: number;
  pending_value: number;
  products: number;
  active_products: number;
  fallback_products: number;
  daily: { date: string; revenue: number; orders: number }[];
  top_products: { name: string; units: number; revenue: number }[];
  low_stock: { id: string; name: string; sizes: Record<string, number> }[];
  recent_orders: Order[];
  to_call: number;
}

function RevenueChart({ data }: { data: Stats["daily"] }) {
  const [hover, setHover] = useState<number | null>(null);
  const max = Math.max(1, ...data.map((d) => d.revenue));
  return (
    <div className="admin-card">
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <p className="font-semibold">Confirmed revenue · last 14 days</p>
        {hover !== null && (
          <p className="text-xs text-ink-500 sm:text-sm">
            {new Date(data[hover].date).toLocaleDateString("en-GB", { day: "numeric", month: "short" })} · <b className="text-ink">{money(data[hover].revenue)}</b> · {data[hover].orders} orders
          </p>
        )}
      </div>
      <div className="mt-6 flex h-36 touch-pan-y items-end gap-1 sm:h-44 sm:gap-1.5" onMouseLeave={() => setHover(null)}>
        {data.map((d, i) => (
          <div key={d.date} className="flex h-full flex-1 flex-col justify-end" onMouseEnter={() => setHover(i)} onPointerDown={() => setHover(i)}>
            <motion.div
              initial={{ height: 0 }}
              animate={{ height: `${Math.max(2, (d.revenue / max) * 100)}%` }}
              transition={{ duration: 0.6, delay: i * 0.02, ease: [0.22, 1, 0.36, 1] }}
              className={`w-full rounded-t-lg transition-colors ${hover === i ? "bg-ember" : d.revenue ? "bg-fg" : "bg-fg/10"}`}
            />
          </div>
        ))}
      </div>
      <div className="mt-2 flex justify-between text-[10px] text-ink-300">
        <span>{data[0] && new Date(data[0].date).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}</span>
        <span>Today</span>
      </div>
    </div>
  );
}

export default function Overview() {
  const call = useAdminApi();
  const [s, setS] = useState<Stats | null>(null);
  const load = useCallback(() => call<Stats>("/api/admin/stats").then(setS).catch(() => {}), [call]);
  useEffect(() => {
    load();
    window.addEventListener(ADMIN_EVENT, load);
    return () => window.removeEventListener(ADMIN_EVENT, load);
  }, [load]);

  if (!s)
    return (
      <div className="grid gap-4 md:grid-cols-4">
        {Array.from({ length: 8 }).map((_, i) => <div key={i} className="skeleton h-28" />)}
      </div>
    );

  const pending = s.orders_by_status.pending_payment ?? 0;
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-sm text-ink-500">{new Date().toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" })}</p>
          <h1 className="font-display text-3xl font-bold tracking-tight md:text-4xl">Store overview</h1>
        </div>
        <Link href="/admin/products?new=1" className="btn-ember h-11">+ Add product</Link>
      </div>

      {s.fallback_products > 0 && (
        <div className="flex flex-col items-start justify-between gap-3 rounded-3xl border border-amber-200 bg-amber-50 p-4 sm:flex-row sm:items-center">
          <p className="flex items-center gap-2 text-sm text-amber-900">
            <Archive className="h-4 w-4 shrink-0" /> {s.fallback_products} demo items are live so the store isn’t empty. Remove them once your real stock is uploaded.
          </p>
          <Link href="/admin/products?filter=fallback" className="btn h-9 bg-amber-900 px-4 text-white">Manage demo items</Link>
        </div>
      )}

      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <Stat
          accent icon={Wallet} label="Revenue" sub="Confirmed sales"
          value={<><span className="2xl:hidden"><CountUp value={s.revenue} format={moneyCompact} /></span><span className="hidden 2xl:inline"><CountUp value={s.revenue} format={money} /></span></>}
        />
        <Stat icon={Clock} label="Pending" value={<CountUp value={pending} />} sub={`${moneyCompact(s.pending_value)} due`} />
        <Stat icon={Package} label="Orders" value={<CountUp value={s.total_orders} />} sub={`${s.orders_by_status.delivered ?? 0} delivered`} />
        <Stat icon={Shirt} label="Products" value={<><CountUp value={s.active_products} /><span className="text-fg-subtle">/{s.products}</span></>} sub={`${s.low_stock.length} low stock`} />
      </div>

      <div className="grid gap-4 lg:grid-cols-[1.6fr_1fr]">
        <RevenueChart data={s.daily} />
        <div className="admin-card">
          <p className="font-semibold">Order pipeline</p>
          <Link href="/admin/orders?status=to_call" className="mt-3 flex items-center justify-between rounded-2xl bg-ember-50 px-3 py-2 transition hover:bg-ember-100">
            <span className="flex items-center gap-2 text-sm font-semibold text-ember-700"><Phone className="h-4 w-4" /> Customers to call</span>
            <span className="font-display text-lg font-bold text-ember-700">{s.to_call ?? 0}</span>
          </Link>
          <div className="mt-3 space-y-3">
            {Object.entries(s.orders_by_status).map(([k, v]) => (
              <Link key={k} href={`/admin/orders?status=${k}`} className="flex items-center justify-between rounded-2xl px-2 py-1.5 transition hover:bg-ink/[.03]">
                <StatusBadge status={k} />
                <span className="font-display text-lg font-bold">{v}</span>
              </Link>
            ))}
          </div>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-[1.6fr_1fr]">
        <div className="admin-card">
          <div className="flex items-center justify-between">
            <p className="font-semibold">Latest orders</p>
            <Link href="/admin/orders" className="flex items-center gap-1 text-sm font-semibold text-ember">All orders <ArrowRight className="h-4 w-4" /></Link>
          </div>
          <ul className="mt-3 divide-y divide-ink/5">
            {s.recent_orders.length === 0 && <li className="py-8 text-center text-sm text-ink-500">No orders yet; they’ll pop in here live.</li>}
            {s.recent_orders.map((o) => (
              <li key={o.id}>
                <Link href={`/admin/orders?open=${o.id}`} className="flex items-center gap-3 py-3">
                  <div className="grid h-10 w-10 place-items-center rounded-2xl bg-ink/5 text-sm font-bold">{o.customer.full_name.charAt(0)}</div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold">{o.customer.full_name}</p>
                    <p className="font-mono text-xs text-ink-500">{o.reference} · {timeAgo(o.created_at)}</p>
                  </div>
                  <StatusBadge status={o.status} />
                  <p className="hidden w-24 text-right text-sm font-bold sm:block">{money(o.total)}</p>
                </Link>
              </li>
            ))}
          </ul>
        </div>
        <div className="space-y-4">
          <div className="admin-card">
            <p className="font-semibold">Best sellers</p>
            <ul className="mt-3 space-y-2.5">
              {s.top_products.length === 0 && <li className="text-sm text-ink-500">Appears once payments are confirmed.</li>}
              {s.top_products.map((t, i) => (
                <li key={t.name} className="flex items-center gap-3 text-sm">
                  <span className="grid h-7 w-7 place-items-center rounded-full bg-ember-50 text-xs font-bold text-ember">{i + 1}</span>
                  <span className="min-w-0 flex-1 truncate">{t.name}</span>
                  <span className="text-ink-500">{t.units} sold</span>
                </li>
              ))}
            </ul>
          </div>
          <div className="admin-card">
            <p className="flex items-center gap-2 font-semibold"><AlertTriangle className="h-4 w-4 text-amber-500" /> Low stock</p>
            <ul className="mt-3 space-y-2">
              {s.low_stock.length === 0 && <li className="text-sm text-ink-500">All sizes well stocked.</li>}
              {s.low_stock.slice(0, 6).map((l) => (
                <li key={l.id} className="text-sm">
                  <Link href={`/admin/products?edit=${l.id}`} className="font-medium hover:text-ember">{l.name}</Link>
                  <p className="text-xs text-ink-500">{Object.entries(l.sizes).map(([k, v]) => `${k}: ${v}`).join(" · ")}</p>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}
