"use client";
import { AnimatePresence, motion } from "framer-motion";
import { AlertTriangle, X } from "lucide-react";
import { cn, STATUS_META } from "@/lib/format";
import { useScrollLock } from "@/lib/hooks";
import { useEffect } from "react";
import { DialogLayer, dialogMotion, Portal } from "@/components/ui/dialog";

export function StatusBadge({ status }: { status: string }) {
  const m = STATUS_META[status] ?? STATUS_META.pending_payment;
  return (
    <span className={cn("inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold", m.tone)}>
      <span className={cn("h-1.5 w-1.5 rounded-full", m.dot, status === "pending_payment" && "animate-pulse")} />
      {m.label}
    </span>
  );
}

/** Centred dialog on every screen size (phones included). It never grows past the visible screen,
 *  moves above the on-screen keyboard, and scrolls inside with the title pinned. */
export function Modal({ open, onClose, title, children, wide = false }: { open: boolean; onClose: () => void; title: string; children: React.ReactNode; wide?: boolean }) {
  useScrollLock(open);
  useEffect(() => {
    if (!open) return;
    const k = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", k);
    return () => document.removeEventListener("keydown", k);
  }, [open, onClose]);
  return (
    <Portal>
    {/* keeps the admin colour tokens after leaving the admin layout's DOM tree */}
    <div className="admin-mono">
    <AnimatePresence>
      {open && (
        <>
          <motion.div className="fixed inset-0 z-[90] bg-ink/50 backdrop-blur-sm" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose} />
          <DialogLayer open={open} className="z-[91]">
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-label={title}
              {...dialogMotion}
              className={cn("flex w-full flex-col overflow-hidden rounded-[1.75rem] bg-bone shadow-2xl sm:rounded-[2rem]", wide ? "max-w-4xl" : "max-w-lg")}
            >
              <div className="flex shrink-0 items-center justify-between gap-3 px-5 pb-3 pt-4 sm:px-7 sm:pb-4 sm:pt-6">
                <h2 className="min-w-0 truncate font-display text-lg font-bold sm:text-xl">{title}</h2>
                <button onClick={onClose} className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-surface transition hover:rotate-90" aria-label="Close">
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-5 sm:px-7 sm:pb-7">{children}</div>
            </motion.div>
          </DialogLayer>
        </>
      )}
    </AnimatePresence>
    </div>
    </Portal>
  );
}

export function Confirm({ open, title, body, confirmLabel = "Delete", onConfirm, onClose, busy }: { open: boolean; title: string; body: string; confirmLabel?: string; onConfirm: () => void; onClose: () => void; busy?: boolean }) {
  return (
    <Modal open={open} onClose={onClose} title={title}>
      <div className="flex gap-3 rounded-2xl bg-rose-50 p-4 text-sm text-rose-800">
        <AlertTriangle className="h-5 w-5 shrink-0" /> {body}
      </div>
      <div className="mt-5 grid grid-cols-2 gap-2">
        <button onClick={onClose} className="btn-ghost">Cancel</button>
        <button onClick={onConfirm} disabled={busy} className="btn bg-rose-600 text-white hover:bg-rose-700">{busy ? "Working…" : confirmLabel}</button>
      </div>
    </Modal>
  );
}

/** Overview stat tile. Every tile has the same fixed height; label and caption stay on one line. */
export function Stat({ label, value, sub, accent = false, icon: Icon, className }: { label: string; value: React.ReactNode; sub?: string; accent?: boolean; icon?: React.ElementType; className?: string }) {
  return (
    <div className={cn("admin-card relative flex h-[8.5rem] flex-col overflow-hidden !p-4 transition duration-300 ease-sv hover:-translate-y-0.5 hover:shadow-pop sm:h-36 sm:!p-5", accent && "!border-transparent !bg-deep text-white", className)}>
      {accent && <div className="pointer-events-none absolute -right-12 -top-12 h-40 w-40 rounded-full bg-ember/40 blur-3xl" />}
      <div className="relative flex items-center justify-between gap-2">
        <p className={cn("min-w-0 truncate text-[11px] font-semibold uppercase tracking-[.08em]", accent ? "text-white/55" : "text-fg-muted")}>{label}</p>
        {Icon && <span className={cn("grid h-8 w-8 shrink-0 place-items-center rounded-xl", accent ? "bg-white/10 text-amber-300" : "bg-ember-50 text-ember")}><Icon className="h-4 w-4" /></span>}
      </div>
      <p className="relative mt-auto truncate whitespace-nowrap font-display text-[1.6rem] font-bold leading-none tracking-tight tabular-nums sm:text-3xl">{value}</p>
      {sub && <p className={cn("relative mt-1.5 truncate text-xs", accent ? "text-white/60" : "text-ink-500")}>{sub}</p>}
    </div>
  );
}
