"use client";
/* Micro-interactions shared across the app. All honour prefers-reduced-motion. */
import { animate, AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/format";

/** Runs `cb` when `value` changes after the first render. */
export function useChanged<T>(value: T, cb: (prev: T) => void) {
  const prev = useRef(value);
  const first = useRef(true);
  useEffect(() => {
    if (first.current) { first.current = false; prev.current = value; return; }
    if (prev.current !== value) { const p = prev.current; prev.current = value; cb(p); }
  }, [value]); // eslint-disable-line react-hooks/exhaustive-deps
}

/** Counts up to a number on first show and eases to new values when live data changes. */
export function CountUp({ value, format = (n: number) => Math.round(n).toLocaleString("en-GH"), duration = 0.8 }: { value: number; format?: (n: number) => string; duration?: number }) {
  const reduce = useReducedMotion();
  const ref = useRef<HTMLSpanElement>(null);
  const from = useRef(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (reduce) { el.textContent = format(value); from.current = value; return; }
    const c = animate(from.current, value, { duration, ease: [0.22, 1, 0.36, 1], onUpdate: (v) => { el.textContent = format(v); } });
    from.current = value;
    return () => c.stop();
  }, [value, reduce]); // eslint-disable-line react-hooks/exhaustive-deps
  return <span ref={ref} className="tabular-nums">{format(reduce ? value : 0)}</span>;
}

/** Wraps a badge: a quick pop whenever `value` goes up (item added, new order). */
export function Bump({ value, children, className }: { value: number; children: React.ReactNode; className?: string }) {
  const [n, setN] = useState(0);
  useChanged(value, (prev) => { if (value > prev) setN((x) => x + 1); });
  return (
    <motion.span key={n} className={cn("inline-flex", className)} initial={n ? { scale: 1 } : false} animate={n ? { scale: [1, 1.3, 0.9, 1] } : undefined} transition={{ duration: 0.45 }}>
      {children}
    </motion.span>
  );
}

/** Thin progress bar along the bottom edge of a header while navigating. */
export function TopProgress() {
  const path = usePathname();
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    const click = (e: MouseEvent) => {
      const a = (e.target as HTMLElement)?.closest?.("a[href]") as HTMLAnchorElement | null;
      if (!a || a.target === "_blank" || e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
      const url = new URL(a.href, location.href);
      if (url.origin === location.origin && url.pathname + url.search !== location.pathname + location.search) setBusy(true);
    };
    document.addEventListener("click", click, true);
    return () => document.removeEventListener("click", click, true);
  }, []);
  useEffect(() => { setBusy(false); }, [path]);
  useEffect(() => { if (!busy) return; const t = setTimeout(() => setBusy(false), 6000); return () => clearTimeout(t); }, [busy]);
  return (
    <div aria-hidden className="pointer-events-none absolute inset-x-6 bottom-0 h-[2px] overflow-hidden rounded-full">
      <AnimatePresence>{busy && <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, transition: { duration: 0.3 } }} className="sv-progress h-full" />}</AnimatePresence>
    </div>
  );
}

/** Fly a small swatch from a button to the header bag (add-to-cart feedback). */
export function flyToCart(from: HTMLElement | null, color?: string | null) {
  if (typeof window === "undefined" || !from || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const target = Array.from(document.querySelectorAll<HTMLElement>("[data-cart-target]")).find((el) => el.offsetParent !== null);
  if (!target) return;
  const a = from.getBoundingClientRect();
  const b = target.getBoundingClientRect();
  const dot = document.createElement("div");
  dot.setAttribute("aria-hidden", "true");
  Object.assign(dot.style, {
    position: "fixed", left: `${a.left + a.width / 2 - 22}px`, top: `${a.top + a.height / 2 - 22}px`, width: "44px", height: "44px",
    borderRadius: "999px", zIndex: "200", pointerEvents: "none", background: color || "#ff5a1f",
    boxShadow: "0 8px 24px rgba(255,90,31,.45)", border: "3px solid white",
  });
  document.body.appendChild(dot);
  const dx = b.left + b.width / 2 - (a.left + a.width / 2);
  const dy = b.top + b.height / 2 - (a.top + a.height / 2);
  const anim = dot.animate(
    [
      { transform: "translate(0,0) scale(1)", opacity: 1 },
      { transform: `translate(${dx * 0.6}px, ${dy - 80}px) scale(.8)`, opacity: 1, offset: 0.55 },
      { transform: `translate(${dx}px, ${dy}px) scale(.25)`, opacity: 0.4 },
    ],
    { duration: 650, easing: "cubic-bezier(.5,0,.3,1)" }
  );
  anim.onfinish = () => {
    dot.remove();
    target.animate([{ transform: "scale(1)" }, { transform: "scale(1.22)" }, { transform: "scale(1)" }], { duration: 300 });
  };
  try { navigator.vibrate?.(12); } catch {}
}
