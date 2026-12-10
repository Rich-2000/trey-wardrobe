import { cn } from "@/lib/format";

/** Trey Wardrobe 2D mark: a hanger whose hook and bar form a "T", inside a soft badge. */
export function LogoMark({ className, inverted = false }: { className?: string; inverted?: boolean }) {
  // default follows the theme (dark badge in light mode, light badge in dark mode)
  const bg = inverted ? "#ffffff" : "rgb(var(--inverse))";
  const fg = inverted ? "#111111" : "rgb(var(--inverse-fg))";
  return (
    <svg viewBox="0 0 48 48" className={cn("h-9 w-9", className)} aria-hidden="true">
      <rect width="48" height="48" rx="14" style={{ fill: bg }} />
      {/* hook */}
      <path d="M24 17.2v-2.4a3.6 3.6 0 1 0-3.6-3.6" fill="none" style={{ stroke: fg }} strokeWidth="2.6" strokeLinecap="round" />
      {/* hanger body = T bar + shoulders */}
      <path d="M24 17.4 L9.5 29.6 Q8 31 10 31 H38 Q40 31 38.5 29.6 Z" fill="none" style={{ stroke: fg }} strokeWidth="2.6" strokeLinejoin="round" />
      {/* T stem */}
      <path d="M24 31v7.6" stroke="#ff5a1f" strokeWidth="3" strokeLinecap="round" />
      <circle cx="24" cy="40.6" r="1.6" fill="#ff5a1f" />
    </svg>
  );
}

export function Logo({ className, inverted = false, compact = false }: { className?: string; inverted?: boolean; compact?: boolean }) {
  return (
    <span className={cn("inline-flex items-center gap-2.5", className)} aria-label="Trey Wardrobe">
      <LogoMark inverted={inverted} />
      {!compact && (
        <span className="flex flex-col leading-none">
          <span className={cn("font-display text-[19px] font-bold tracking-[-0.04em]", inverted ? "text-white" : "text-ink")}>
            TREY<span style={{ color: "#ff5a1f" }}>.</span>
          </span>
          <span className={cn("mt-0.5 text-[8.5px] font-semibold tracking-[0.42em]", inverted ? "text-white/60" : "text-ink-500")}>WARDROBE</span>
        </span>
      )}
    </span>
  );
}
