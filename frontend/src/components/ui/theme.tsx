"use client";
import { Check, Monitor, Moon, Sun } from "lucide-react";
import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/format";

type Theme = "light" | "dark" | "system";
const KEY = "trey-theme";
const Ctx = createContext<{ theme: Theme; resolved: "light" | "dark"; setTheme: (t: Theme) => void }>({
  theme: "system", resolved: "light", setTheme: () => {},
});

const system = () => (typeof window !== "undefined" && window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");
/** Browser / status-bar colour. It must equal the header's background exactly, or phones show a
 *  hard line where the status bar meets the header. The admin uses a cooler white than the shop. */
export const BAR_COLOURS = { shop: { light: "#f6f4ef", dark: "#0c0c0e" }, admin: { light: "#fafafa", dark: "#0c0c0e" } } as const;
export function syncThemeColour(r?: "light" | "dark") {
  if (typeof document === "undefined") return;
  const mode = r ?? (document.documentElement.classList.contains("dark") ? "dark" : "light");
  const area = location.pathname.startsWith("/admin") ? "admin" : "shop";
  const c = BAR_COLOURS[area][mode];
  // exactly one tag, with no media query, so the app's own Light/Dark choice wins over the device setting
  const tags = document.querySelectorAll('meta[name="theme-color"]');
  tags.forEach((t, i) => (i === 0 ? (t.removeAttribute("media"), t.setAttribute("content", c)) : t.remove()));
  if (!tags.length) { const m = document.createElement("meta"); m.name = "theme-color"; m.content = c; document.head.appendChild(m); }
}
function apply(r: "light" | "dark") {
  const el = document.documentElement;
  el.classList.toggle("dark", r === "dark");
  el.style.colorScheme = r;
  syncThemeColour(r);
}

/** Runs before paint (inlined in <head>) so the page never flashes the wrong theme. */
export const themeScript = `(function(){try{var t=localStorage.getItem("${KEY}")||"system";var d=t==="dark"||(t==="system"&&matchMedia("(prefers-color-scheme: dark)").matches);if(d)document.documentElement.classList.add("dark");document.documentElement.style.colorScheme=d?"dark":"light";var a=location.pathname.indexOf("/admin")===0;var c=d?"#0c0c0e":a?"#fafafa":"#f6f4ef";var m=document.querySelector('meta[name="theme-color"]');if(m){m.removeAttribute("media");m.setAttribute("content",c)}}catch(e){}})()`;

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [theme, setThemeState] = useState<Theme>("system");
  const [resolved, setResolved] = useState<"light" | "dark">("light");

  useEffect(() => {
    let t: Theme = "system";
    try { t = (localStorage.getItem(KEY) as Theme) || "system"; } catch {}
    setThemeState(t);
    setResolved(t === "system" ? system() : t);
  }, []);
  useEffect(() => {
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const h = () => { if (theme === "system") { const r = system(); setResolved(r); apply(r); } };
    mq.addEventListener("change", h);
    return () => mq.removeEventListener("change", h);
  }, [theme]);

  const setTheme = useCallback((t: Theme) => {
    const r = t === "system" ? system() : t;
    document.documentElement.classList.add("theme-transitioning");
    setThemeState(t); setResolved(r); apply(r);
    try { localStorage.setItem(KEY, t); } catch {}
    setTimeout(() => document.documentElement.classList.remove("theme-transitioning"), 300);
  }, []);

  return <Ctx.Provider value={{ theme, resolved, setTheme }}>{children}</Ctx.Provider>;
}

export const useTheme = () => useContext(Ctx);

/** Re-checks the status-bar colour when moving between the shop and the admin. */
export function ThemeColourSync() {
  const path = usePathname();
  const { resolved } = useTheme();
  useEffect(() => { syncThemeColour(); }, [path, resolved]);
  return null;
}

const OPTS = [
  { v: "light", l: "Light", I: Sun },
  { v: "dark", l: "Dark", I: Moon },
  { v: "system", l: "System", I: Monitor },
] as const;

/** Light / Dark / System segmented switch. */
export function ThemeSwitch({ className }: { className?: string }) {
  const { theme, setTheme } = useTheme();
  return (
    <div role="radiogroup" aria-label="Appearance" className={cn("grid grid-cols-3 gap-1 rounded-xl bg-surface-2 p-1", className)}>
      {OPTS.map(({ v, l, I }) => (
        <button
          key={v}
          type="button"
          role="radio"
          aria-checked={theme === v}
          onClick={(e) => { e.preventDefault(); e.stopPropagation(); setTheme(v); }}
          className={cn("flex h-8 items-center justify-center gap-1.5 rounded-lg text-xs font-medium transition", theme === v ? "bg-surface text-fg shadow-card" : "text-fg-muted hover:text-fg")}
        >
          <I className="h-3.5 w-3.5" /> {l}
        </button>
      ))}
    </div>
  );
}

/** Toolbar theme menu: Light, Dark or System (follows the device automatically). */
export function ThemeToggle() {
  const { theme, resolved, setTheme } = useTheme();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const down = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("mousedown", down);
    document.addEventListener("keydown", key);
    return () => { document.removeEventListener("mousedown", down); document.removeEventListener("keydown", key); };
  }, [open]);
  const dark = resolved === "dark";
  const sys = theme === "system";
  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className={cn("icon-btn", open && "bg-surface-2 text-fg")}
        aria-label={`Theme: ${theme}`}
        aria-haspopup="menu"
        aria-expanded={open}
        title="Theme"
      >
        <Sun className={cn("absolute h-[18px] w-[18px] transition-all duration-500 ease-sv", !sys && !dark ? "rotate-0 scale-100 opacity-100" : "rotate-90 scale-0 opacity-0")} />
        <Moon className={cn("absolute h-[18px] w-[18px] transition-all duration-500 ease-sv", !sys && dark ? "rotate-0 scale-100 opacity-100" : "-rotate-90 scale-0 opacity-0")} />
        <Monitor className={cn("absolute h-[18px] w-[18px] transition-all duration-500 ease-sv", sys ? "scale-100 opacity-100" : "scale-0 opacity-0")} />
      </button>
      {open && (
        <div role="menu" className="absolute right-0 top-[calc(100%+8px)] z-[80] w-44 origin-top-right rounded-2xl border border-line bg-surface p-1.5 shadow-pop">
          {OPTS.map(({ v, l, I }) => (
            <button
              key={v}
              type="button"
              role="menuitemradio"
              aria-checked={theme === v}
              onClick={() => { setTheme(v); setOpen(false); }}
              className={cn("flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-[13px] font-medium transition", theme === v ? "bg-surface-2 text-fg" : "text-fg-muted hover:bg-surface-2 hover:text-fg")}
            >
              <I className="h-4 w-4" />
              <span className="flex-1">{l}{v === "system" && <span className="block text-[11px] font-normal text-fg-subtle">Matches your device</span>}</span>
              {theme === v && <Check className="h-4 w-4 text-ember" />}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
