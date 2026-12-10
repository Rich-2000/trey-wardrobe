"use client";
import { Minus, Plus } from "lucide-react";
import { useEffect, useState } from "react";
import { cn } from "@/lib/format";
import { MAX_QTY } from "@/lib/store";

/** Quantity control: +/- buttons and a typeable field, so any quantity (1–50) can be chosen. */
export function QtyStepper({ value, onChange, small = false, max = MAX_QTY }: { value: number; onChange: (v: number) => void; small?: boolean; max?: number }) {
  const [draft, setDraft] = useState(String(value));
  useEffect(() => setDraft(String(value)), [value]);
  const commit = (v: string) => {
    const n = Math.min(max, Math.max(1, parseInt(v.replace(/\D/g, ""), 10) || 1));
    onChange(n);
    setDraft(String(n));
  };
  const h = small ? "h-8" : "h-12";
  return (
    <div className={cn("inline-flex items-center rounded-full border border-ink/10 bg-surface", h)}>
      <button type="button" onClick={() => onChange(Math.max(1, value - 1))} disabled={value <= 1} className={cn("grid place-items-center rounded-full transition hover:bg-ink/5 active:scale-90 disabled:opacity-30", small ? "w-8" : "w-12")} aria-label="Decrease quantity">
        <Minus className="h-3.5 w-3.5" />
      </button>
      <input
        value={draft}
        inputMode="numeric"
        aria-label="Quantity"
        onChange={(e) => setDraft(e.target.value.replace(/\D/g, "").slice(0, 2))}
        onBlur={(e) => commit(e.target.value)}
        onKeyDown={(e) => e.key === "Enter" && commit((e.target as HTMLInputElement).value)}
        className={cn("bg-transparent text-center font-semibold outline-none", small ? "w-7 text-sm" : "w-10")}
      />
      <button type="button" onClick={() => onChange(Math.min(max, value + 1))} disabled={value >= max} className={cn("grid place-items-center rounded-full transition hover:bg-ink/5 active:scale-90 disabled:opacity-30", small ? "w-8" : "w-12")} aria-label="Increase quantity">
        <Plus className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}
