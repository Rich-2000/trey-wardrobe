"use client";
import { Archive, ExternalLink, Eye, EyeOff, Link2, Pencil, Plus, Search, Trash2 } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { useAdminApi, viewAction } from "@/components/admin/adminApi";
import { ProductEditor } from "@/components/admin/ProductEditor";
import { Confirm, Modal } from "@/components/admin/ui";
import { ProductVisual } from "@/components/store/ProductVisual";
import { ApiError } from "@/lib/api";
import { CATEGORY_LABEL, cn, money } from "@/lib/format";
import { useDebounced } from "@/lib/hooks";
import type { Paged, Product } from "@/lib/types";

const FILTERS = [["all", "All"], ["active", "Visible"], ["hidden", "Hidden"], ["low", "Low stock"], ["fallback", "Demo items"]] as const;

function ProductsInner() {
  const call = useAdminApi();
  const params = useSearchParams();
  const router = useRouter();
  const [filter, setFilter] = useState<string>(params.get("filter") ?? "all");
  const [q, setQ] = useState("");
  const dq = useDebounced(q);
  const [data, setData] = useState<Paged<Product> | null>(null);
  const [editing, setEditing] = useState<Product | null | "new">(params.get("new") ? "new" : null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [confirm, setConfirm] = useState<{ kind: "one" | "bulk" | "fallback"; product?: Product } | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    const s = new URLSearchParams({ filter, limit: "100" });
    if (dq.trim()) s.set("q", dq.trim().slice(0, 60));
    return call<Paged<Product>>(`/api/admin/products?${s}`).then(setData).catch(() => {});
  }, [call, filter, dq]);
  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    const id = params.get("edit");
    if (id && data) {
      const p = data.items.find((x) => x.id === id);
      if (p) setEditing(p);
    }
  }, [params, data]);

  const toggleActive = async (p: Product) => {
    try {
      await call(`/api/admin/products/${p.id}`, { method: "PATCH", body: JSON.stringify({ is_active: !p.is_active }) });
      toast.success(p.is_active ? "Hidden from store" : "Now visible in store", p.is_active ? undefined : { action: viewAction(`/product/${p.slug}`) });
      load();
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : "Update failed");
    }
  };

  const runDelete = async () => {
    if (!confirm) return;
    setBusy(true);
    try {
      if (confirm.kind === "one" && confirm.product) await call(`/api/admin/products/${confirm.product.id}`, { method: "DELETE" });
      if (confirm.kind === "bulk") await call("/api/admin/products/bulk-delete", { method: "POST", body: JSON.stringify([...selected]) });
      if (confirm.kind === "fallback") {
        const r = await call<{ deleted: number }>("/api/admin/fallback-products", { method: "DELETE" });
        toast.success(`${r.deleted} demo items removed`, { action: viewAction("/shop") });
      } else toast.success("Deleted");
      setSelected(new Set());
      setConfirm(null);
      load();
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : "Delete failed");
    } finally {
      setBusy(false);
    }
  };

  const fallbackCount = data?.items.filter((p) => p.is_fallback).length ?? 0;
  const closeEditor = () => { setEditing(null); if (params.get("new") || params.get("edit")) router.replace("/admin/products"); };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl font-bold tracking-tight md:text-4xl">Products</h1>
          <p className="text-sm text-ink-500">{data?.total ?? "…"} items · changes go live instantly</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {(filter === "fallback" || fallbackCount > 0) && (
            <button onClick={() => setConfirm({ kind: "fallback" })} className="btn h-11 border border-amber-300 bg-amber-50 px-4 text-amber-900 hover:bg-amber-100">
              <Archive className="h-4 w-4" /> Delete all demo items
            </button>
          )}
          <button onClick={() => setEditing("new")} className="btn-ember h-11"><Plus className="h-4 w-4" /> New product</button>
        </div>
      </div>

      <div className="flex flex-col gap-3 md:flex-row md:items-center">
        <div className="relative flex-1">
          <Search className="absolute left-4 top-3.5 h-4 w-4 text-ink-300" />
          <input value={q} onChange={(e) => setQ(e.target.value)} maxLength={60} placeholder="Search products" className="field pl-10" />
        </div>
        <div className="no-scrollbar flex gap-2 overflow-x-auto">
          {FILTERS.map(([k, l]) => (
            <button key={k} onClick={() => setFilter(k)} className={cn("pill h-9 shrink-0", filter === k && "pill-active")}>{l}</button>
          ))}
        </div>
      </div>

      {selected.size > 0 && (
        <div className="sticky top-[calc(4rem+var(--safe-top))] z-20 flex items-center justify-between rounded-2xl bg-deep px-4 py-3 text-sm text-white lg:top-4">
          <span>{selected.size} selected</span>
          <div className="flex gap-2">
            <button onClick={() => setSelected(new Set())} className="rounded-full px-3 py-1.5 hover:bg-white/10">Clear</button>
            <button onClick={() => setConfirm({ kind: "bulk" })} className="flex items-center gap-1.5 rounded-full bg-rose-600 px-3 py-1.5 font-semibold"><Trash2 className="h-4 w-4" /> Delete</button>
          </div>
        </div>
      )}

      <div className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 xl:grid-cols-4">
        {!data && Array.from({ length: 8 }).map((_, i) => <div key={i} className="skeleton aspect-[3/4]" />)}
        {data?.items.map((p) => {
          const sel = selected.has(p.id);
          const low = Object.entries(p.stock ?? {}).filter(([, v]) => v <= 3);
          return (
            <div key={p.id} className={cn("admin-card group relative !p-2 transition", sel && "ring-2 ring-ember", !p.is_active && "opacity-60")}>
              <div className="relative aspect-[4/5] overflow-hidden rounded-2xl">
                <ProductVisual image={p.images[0]} type={p.garment_type} color={p.colors[0]?.hex ?? "#ddd"} fit={p.fit} alt={p.name} />
                <label className="absolute left-2 top-2 grid h-7 w-7 cursor-pointer place-items-center rounded-lg bg-surface/90 shadow">
                  <input type="checkbox" checked={sel} onChange={() => setSelected((s) => { const n = new Set(s); if (n.has(p.id)) n.delete(p.id); else n.add(p.id); return n; })} className="h-4 w-4 accent-black dark:accent-white" aria-label={`Select ${p.name}`} />
                </label>
                <div className="absolute right-2 top-2 flex flex-col items-end gap-1">
                  {p.is_fallback && <span className="rounded-full bg-amber-400 px-2 py-0.5 text-[10px] font-bold">Demo</span>}
                  {!p.is_active && <span className="rounded-full bg-inverse px-2 py-0.5 text-[10px] font-bold text-inverse-fg">Hidden</span>}
                  {p.tags.includes("brand-check") && <span className="rounded-full bg-amber-400 px-2 py-0.5 text-[10px] font-bold text-ink-900" title="Photo shows another brand's logo. Publish only if this is genuine stock.">Check brand</span>}
                  {p.is_featured && <span className="rounded-full bg-ember px-2 py-0.5 text-[10px] font-bold text-white">Pick</span>}
                </div>
                <div className="absolute inset-x-1.5 bottom-1.5 flex gap-1 opacity-100 sm:inset-x-2 sm:bottom-2 sm:gap-1.5 transition can-hover:translate-y-2 can-hover:opacity-0 can-hover:group-focus-within:translate-y-0 can-hover:group-focus-within:opacity-100 can-hover:group-hover:translate-y-0 can-hover:group-hover:opacity-100">
                  <button onClick={() => setEditing(p)} className="glass flex h-9 min-w-0 flex-1 items-center justify-center gap-1 rounded-full text-xs font-semibold"><Pencil className="h-3.5 w-3.5 shrink-0" /> <span className="hidden min-[380px]:inline">Edit</span></button>
                  <button onClick={() => toggleActive(p)} className="glass grid h-9 w-8 shrink-0 place-items-center rounded-full sm:w-9" aria-label={p.is_active ? "Hide" : "Show"}>{p.is_active ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}</button>
                  <button
                    onClick={async () => {
                      try { await navigator.clipboard.writeText(`${window.location.origin}/product/${p.slug}`); toast.success("Product link copied", { description: "Share it on WhatsApp, Instagram or Facebook" }); } catch { toast.error("Copy failed"); }
                    }}
                    className="glass grid h-9 w-8 shrink-0 place-items-center rounded-full sm:w-9"
                    aria-label="Copy product link"
                    title="Copy share link"
                  ><Link2 className="h-3.5 w-3.5" /></button>
                  <button onClick={() => setConfirm({ kind: "one", product: p })} className="glass grid h-9 w-8 shrink-0 place-items-center rounded-full text-rose-600 sm:w-9" aria-label="Delete"><Trash2 className="h-3.5 w-3.5" /></button>
                </div>
              </div>
              <div className="p-2">
                <a href={`/product/${p.slug}`} target="_blank" rel="noopener" className="flex min-w-0 items-center gap-1 text-sm font-semibold hover:text-ember"><span className="truncate">{p.name}</span> <ExternalLink className="h-3 w-3 shrink-0 opacity-50" /></a>
                <div className="mt-0.5 flex flex-col-reverse gap-0.5 text-xs text-ink-500 sm:flex-row sm:items-center sm:justify-between sm:gap-2">
                  <span className="truncate capitalize">{CATEGORY_LABEL[p.category]} · {p.gender}</span>
                  <span className="shrink-0 font-bold tabular-nums text-ink">{money(p.price)}</span>
                </div>
                <p className={cn("mt-1 text-[11px]", low.length ? "font-semibold text-ember" : "text-ink-500")}>
                  {p.total_stock} in stock{low.length ? ` · low: ${low.map(([k, v]) => `${k}(${v})`).join(" ")}` : ""}
                </p>
              </div>
            </div>
          );
        })}
      </div>
      {data?.items.length === 0 && (
        <div className="admin-card py-14 text-center">
          <p className="font-display text-xl font-bold">No products here</p>
          <button onClick={() => setEditing("new")} className="btn-ember mt-4">Add your first product</button>
        </div>
      )}

      <Modal open={editing !== null} onClose={closeEditor} title={editing === "new" ? "New product" : "Edit product"} wide>
        {editing !== null && <ProductEditor key={editing === "new" ? "new" : editing.id} product={editing === "new" ? null : editing} onCancel={closeEditor} onSaved={() => { closeEditor(); load(); }} />}
      </Modal>
      <Confirm
        open={!!confirm}
        busy={busy}
        title={confirm?.kind === "fallback" ? "Remove all demo items?" : "Delete product?"}
        body={
          confirm?.kind === "fallback"
            ? "Every demo item will be removed from the store permanently. Products you created or edited are kept. Shoppers who are offline still see the built-in preview collection until they reconnect."
            : confirm?.kind === "bulk"
              ? `${selected.size} products will be permanently deleted. Past orders keep their details.`
              : `“${confirm?.product?.name}” will be permanently deleted. Past orders keep their details.`
        }
        confirmLabel={confirm?.kind === "fallback" ? "Remove demo items" : "Delete"}
        onClose={() => setConfirm(null)}
        onConfirm={runDelete}
      />
    </div>
  );
}

export default function ProductsPage() {
  return (
    <Suspense fallback={null}>
      <ProductsInner />
    </Suspense>
  );
}
