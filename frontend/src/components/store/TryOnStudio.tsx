"use client";
import { motion } from "framer-motion";
import { RotateCcw, Ruler, Sparkles } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { classifyShape, fitReport, recommendSize, SHAPE_TIPS, SIZE_CHART } from "@/lib/fit";
import { cn } from "@/lib/format";
import { useAvatar } from "@/lib/store";
import type { Avatar, Gender } from "@/lib/types";
import { AvatarFigure, type Look } from "./AvatarFigure";

const SKINS = ["#f1c9a5", "#d8a47f", "#b97a4f", "#8d5524", "#6b3e22", "#4a2c1d"];
const HAIR: Avatar["hair"][] = ["short", "long", "bun", "locs"];
const VERDICT = {
  tight: { label: "Tight", cls: "bg-rose-100 text-rose-700" },
  fitted: { label: "Perfect fit", cls: "bg-emerald-100 text-emerald-700" },
  relaxed: { label: "Relaxed", cls: "bg-sky-100 text-sky-700" },
  loose: { label: "Loose", cls: "bg-amber-100 text-amber-800" },
};

function Slider({ label, value, min, max, onChange }: { label: string; value: number; min: number; max: number; onChange: (v: number) => void }) {
  return (
    <label className="block">
      <span className="flex items-center justify-between text-xs font-semibold text-ink-500">
        {label}
        <span className="rounded-full bg-ink/5 px-2 py-0.5 font-mono text-[11px] text-ink">{value} cm</span>
      </span>
      <input type="range" min={min} max={max} value={value} onChange={(e) => onChange(+e.target.value)} className="mt-2 w-full" />
    </label>
  );
}

export interface TryOnProps {
  looks: Look[];               // garments to dress the avatar in
  sizes?: string[];            // sizes available for the primary garment
  onSizeChange?: (s: string) => void;
  compact?: boolean;
  /** gender of the piece being previewed; the avatar frame follows it while on "Auto" */
  gender?: Gender | null;
}

export function TryOnStudio({ looks, sizes = [], onSizeChange, compact = false, gender = null }: TryOnProps) {
  const { avatar, set, reset, frameSource, autoFrame, followPieces } = useAvatar();
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  // match the body frame to the piece (menswear on a masculine frame, womenswear on a feminine one)
  useEffect(() => {
    if (mounted) autoFrame(gender);
  }, [mounted, gender, frameSource, autoFrame]);
  const isAuto = frameSource === "auto";

  const primary = looks[0];
  const a = mounted ? avatar : { ...avatar };
  const shape = classifyShape(a.bust_cm, a.waist_cm, a.hips_cm);
  const rec = useMemo(() => (primary && sizes.length ? recommendSize(a, sizes, primary.type, primary.fit) : null), [a, sizes, primary]);
  const report = primary?.size ? fitReport(a, primary.size, primary.type, primary.fit) : [];

  const update = (patch: Partial<Avatar>) => {
    const next = { ...a, ...patch };
    set({ ...patch, shape: classifyShape(next.bust_cm, next.waist_cm, next.hips_cm) });
  };

  /** "I usually wear…" quick start: sets measurements from the size chart. */
  const usual = (size: string) => {
    const c = SIZE_CHART[size];
    if (c) update({ bust_cm: c.bust - 4, waist_cm: c.waist - 4, hips_cm: c.hips - 4 });
  };

  return (
    <div className={cn("grid gap-6", compact ? "lg:grid-cols-[1fr_1.1fr]" : "lg:grid-cols-[1.05fr_1fr]")}>
      {/* stage */}
      <div className="relative overflow-hidden rounded-[2rem] bg-gradient-to-b from-[#f7efe6] via-[#f3ece2] to-[#e9e1d4]">
        <div className="absolute inset-x-0 top-0 h-1/2 bg-[radial-gradient(60%_60%_at_50%_30%,rgba(255,90,31,.14),transparent)]" />
        <div className="absolute left-4 top-4 z-10 flex flex-wrap gap-2">
          <span className="glass rounded-full px-3 py-1.5 text-xs font-semibold">{shape}</span>
          {primary?.size && <span className="glass rounded-full px-3 py-1.5 text-xs font-semibold">Wearing size {primary.size}</span>}
          {mounted && isAuto && gender && gender !== "unisex" && (
            <span className="glass inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-xs font-semibold" title="The body frame follows each piece. Pick a frame below to keep your own.">
              <Sparkles className="h-3 w-3 text-ember" /> {a.frame === "masculine" ? "Masculine" : "Feminine"} frame
            </span>
          )}
        </div>
        <div className="absolute bottom-4 left-4 z-10 flex items-center gap-1.5 text-[11px] text-ink-500">
          <Ruler className="h-3.5 w-3.5" /> {a.height_cm} cm
        </div>
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
          className={cn("relative mx-auto aspect-[1/2] w-full max-sm:max-h-[56dvh]", compact ? "max-h-[560px] max-w-[300px]" : "max-h-[640px] max-w-[340px]")}
        >
          {mounted ? <AvatarFigure avatar={a} looks={looks} className="h-full w-full drop-shadow-xl" /> : <div className="skeleton h-full w-full" />}
        </motion.div>
      </div>

      {/* controls */}
      <div className="space-y-5">
        <div className="rounded-3xl border border-line bg-surface p-5 shadow-card">
          <p className="flex items-center gap-2 font-display text-lg font-bold">
            <Ruler className="h-5 w-5 text-ember" /> What size do you usually wear?
          </p>
          <p className="mt-1 text-sm text-fg-muted">Start from your usual size, then fine-tune your measurements below.</p>
          <div className="mt-3 flex flex-wrap gap-2">
            {["XS", "S", "M", "L", "XL", "XXL"].map((sz) => (
              <button key={sz} onClick={() => usual(sz)} className="pill h-10 min-w-12 justify-center">
                {sz}
              </button>
            ))}
          </div>
        </div>

        <div className="rounded-3xl border border-line bg-surface p-5 shadow-card">
          <div className="flex items-center justify-between">
            <p className="font-display text-lg font-bold">Fine-tune measurements</p>
            <button onClick={() => reset()} className="flex items-center gap-1 text-xs font-semibold text-ink-500 hover:text-ember">
              <RotateCcw className="h-3.5 w-3.5" /> Reset
            </button>
          </div>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <Slider label="Height" value={a.height_cm} min={140} max={205} onChange={(v) => update({ height_cm: v })} />
            <Slider label="Bust / chest" value={a.bust_cm} min={70} max={140} onChange={(v) => update({ bust_cm: v })} />
            <Slider label="Waist" value={a.waist_cm} min={56} max={140} onChange={(v) => update({ waist_cm: v })} />
            <Slider label="Hips" value={a.hips_cm} min={74} max={150} onChange={(v) => update({ hips_cm: v })} />
          </div>
          <div className="mt-5 grid gap-4 sm:grid-cols-3">
            <div>
              <span className="label">Frame</span>
              <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Body frame">
                <button
                  role="radio"
                  aria-checked={mounted && isAuto}
                  onClick={() => followPieces(gender)}
                  title="Follow each piece: menswear on a masculine frame, womenswear on a feminine frame"
                  className={cn("pill h-8 gap-1 px-3 text-xs", mounted && isAuto && "pill-active")}
                >
                  <Sparkles className="h-3 w-3" /> Auto
                </button>
                {(["feminine", "masculine"] as const).map((fr) => (
                  <button
                    key={fr}
                    role="radio"
                    aria-checked={mounted && !isAuto && a.frame === fr}
                    onClick={() => update({ frame: fr })}
                    className={cn("pill h-8 px-3 text-xs capitalize", mounted && !isAuto && a.frame === fr && "pill-active")}
                  >
                    {fr}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <span className="label">Skin tone</span>
              <div className="flex gap-1.5">
                {SKINS.map((s) => (
                  <button key={s} onClick={() => update({ skin: s })} style={{ background: s }} className={cn("h-7 w-7 rounded-full border-2 transition", a.skin === s ? "scale-110 border-ember" : "border-surface shadow")} aria-label={`Skin tone ${s}`} />
                ))}
              </div>
            </div>
            <div>
              <span className="label">Hair</span>
              <div className="flex flex-wrap gap-1.5">
                {HAIR.map((h) => (
                  <button key={h} onClick={() => update({ hair: h })} className={cn("pill h-8 px-3 text-xs capitalize", a.hair === h && "pill-active")}>
                    {h}
                  </button>
                ))}
              </div>
            </div>
          </div>
          <p className="mt-4 rounded-2xl bg-bone p-3 text-sm text-ink-700">
            <b>{shape}:</b> {SHAPE_TIPS[shape]}
          </p>
        </div>

        {primary && sizes.length > 0 && (
          <div className="rounded-3xl bg-deep p-5 text-white">
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="text-xs uppercase tracking-[0.2em] text-white/50">Our size pick</p>
                <p className="font-display text-3xl font-bold">{rec ?? "-"}</p>
              </div>
              {rec && primary.size !== rec && onSizeChange && (
                <button onClick={() => onSizeChange(rec)} className="btn-ember h-10 px-4">
                  Wear {rec}
                </button>
              )}
            </div>
            <div className="mt-4 flex flex-wrap gap-1.5">
              {sizes.map((s) => (
                <button key={s} onClick={() => onSizeChange?.(s)} className={cn("h-9 min-w-11 rounded-full border px-3 text-sm font-semibold transition", primary.size === s ? "border-ember bg-ember" : "border-white/15 hover:border-white/50")}>
                  {s}
                </button>
              ))}
            </div>
            {report.length > 0 && (
              <div className="mt-4 grid grid-cols-3 gap-2">
                {report.map((r) => (
                  <div key={r.area} className="rounded-2xl bg-white/5 p-3">
                    <p className="text-[11px] uppercase tracking-wider text-white/50">{r.area}</p>
                    <span className={cn("mt-1 inline-block rounded-full px-2 py-0.5 text-[11px] font-bold", VERDICT[r.verdict].cls)}>{VERDICT[r.verdict].label}</span>
                  </div>
                ))}
              </div>
            )}
            <p className="mt-3 text-[11px] text-white/40">Your measurements stay on this device. The figure is a sizing guide, not an exact likeness.</p>
          </div>
        )}
      </div>
    </div>
  );
}
