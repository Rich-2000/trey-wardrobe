"use client";
import { MessageCircle, Search } from "lucide-react";
import { useEffect, useState } from "react";
import { useAdminApi } from "@/components/admin/adminApi";
import { money, timeAgo } from "@/lib/format";
import { useDebounced } from "@/lib/hooks";

interface Customer { phone: string; name: string; email?: string; city?: string; orders: number; spent: number; last_order: string }

export default function CustomersPage() {
  const call = useAdminApi();
  const [q, setQ] = useState("");
  const dq = useDebounced(q);
  const [items, setItems] = useState<Customer[] | null>(null);
  useEffect(() => {
    call<{ items: Customer[] }>(`/api/admin/customers${dq.trim() ? `?q=${encodeURIComponent(dq.trim().slice(0, 60))}` : ""}`).then((r) => setItems(r.items)).catch(() => {});
  }, [call, dq]);

  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-display text-3xl font-bold tracking-tight md:text-4xl">Customers</h1>
        <p className="text-sm text-ink-500">Everyone who has placed an order, grouped by phone number.</p>
      </div>
      <div className="relative max-w-md">
        <Search className="absolute left-4 top-3.5 h-4 w-4 text-ink-300" />
        <input value={q} onChange={(e) => setQ(e.target.value)} maxLength={60} placeholder="Search name or phone" className="field pl-10" />
      </div>
      <div className="admin-card !p-0 overflow-x-auto">
        <table className="w-full min-w-[640px] text-left text-sm">
          <thead className="border-b border-ink/5 text-xs uppercase tracking-wider text-ink-500">
            <tr><th className="px-5 py-3">Customer</th><th>Phone</th><th>City</th><th>Orders</th><th>Spent</th><th>Last order</th><th /></tr>
          </thead>
          <tbody className="divide-y divide-ink/5">
            {!items && <tr><td colSpan={7} className="p-6"><div className="skeleton h-10" /></td></tr>}
            {items?.length === 0 && <tr><td colSpan={7} className="p-10 text-center text-ink-500">No customers yet.</td></tr>}
            {items?.map((c) => (
              <tr key={c.phone} className="hover:bg-ink/[.02]">
                <td className="px-5 py-3"><p className="font-semibold">{c.name}</p>{c.email && <p className="text-xs text-ink-500">{c.email}</p>}</td>
                <td className="font-mono">{c.phone}</td>
                <td>{c.city || "-"}</td>
                <td>{c.orders}</td>
                <td className="font-semibold">{money(c.spent)}</td>
                <td className="text-ink-500">{timeAgo(c.last_order)}</td>
                <td className="pr-4 text-right">
                  <a href={`https://wa.me/233${c.phone.slice(1)}`} target="_blank" rel="noopener noreferrer" className="inline-grid h-9 w-9 place-items-center rounded-full bg-[#25d366] text-white" aria-label="WhatsApp"><MessageCircle className="h-4 w-4" /></a>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
