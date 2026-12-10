"use client";
import { useId, useMemo } from "react";
import { bodyPaths, buildFigure, fitReport, garmentShapes, mirror, smooth, type Figure, type Pt } from "@/lib/fit";
import type { Avatar, Fit, GarmentType } from "@/lib/types";

function shadeHex(hex: string, amt: number) {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.min(255, Math.max(0, ((n >> 16) & 255) + amt));
  const g = Math.min(255, Math.max(0, ((n >> 8) & 255) + amt));
  const b = Math.min(255, Math.max(0, (n & 255) + amt));
  return `#${((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1)}`;
}
const isLight = (hex: string) => {
  const n = parseInt(hex.slice(1), 16);
  return ((n >> 16) & 255) * 0.299 + ((n >> 8) & 255) * 0.587 + (n & 255) * 0.114 > 165;
};

export interface Look { type: GarmentType; color: string; size: string | null; fit: Fit }

function Hair({ f, a, color }: { f: Figure; a: Avatar; color: string }) {
  const { cx, top, w } = f;
  const hy = top + f.H * 0.062;
  const r = w.head;
  if (a.hair === "short")
    return <path d={`M${cx - r * 1.02},${hy} Q${cx - r},${top - 3} ${cx},${top - 4} Q${cx + r},${top - 3} ${cx + r * 1.02},${hy} Q${cx},${top + 6} ${cx - r * 1.02},${hy} Z`} fill={color} />;
  if (a.hair === "bun")
    return (
      <g fill={color}>
        <circle cx={cx} cy={top - r * 0.55} r={r * 0.55} />
        <path d={`M${cx - r * 1.05},${hy + 4} Q${cx - r * 1.05},${top - 4} ${cx},${top - 5} Q${cx + r * 1.05},${top - 4} ${cx + r * 1.05},${hy + 4} Q${cx},${top + 4} ${cx - r * 1.05},${hy + 4} Z`} />
      </g>
    );
  if (a.hair === "locs")
    return (
      <g fill={color}>
        <path d={`M${cx - r * 1.1},${hy + 6} Q${cx - r * 1.1},${top - 6} ${cx},${top - 7} Q${cx + r * 1.1},${top - 6} ${cx + r * 1.1},${hy + 6} Z`} />
        {[-1, -0.6, 0.6, 1].map((k, i) => (
          <rect key={i} x={cx + k * r - 3} y={hy} width={6} height={f.H * 0.13} rx={3} />
        ))}
      </g>
    );
  return (
    <path
      d={`M${cx - r * 1.12},${top + f.H * 0.2} Q${cx - r * 1.35},${top - 6} ${cx},${top - 6} Q${cx + r * 1.35},${top - 6} ${cx + r * 1.12},${top + f.H * 0.2} Q${cx + r * 0.6},${top + f.H * 0.12} ${cx + r * 0.85},${hy} Q${cx},${top + 4} ${cx - r * 0.85},${hy} Q${cx - r * 0.6},${top + f.H * 0.12} ${cx - r * 1.12},${top + f.H * 0.2} Z`}
      fill={color}
    />
  );
}

export function AvatarFigure({
  avatar, looks, className, showFit = true, ghost = false,
}: { avatar: Avatar; looks: Look[]; className?: string; showFit?: boolean; ghost?: boolean }) {
  const id = useId().replace(/:/g, "");
  const f = useMemo(() => buildFigure(avatar), [avatar]);
  const body = useMemo(() => bodyPaths(f), [f]);
  const skin = ghost ? "#e9e4da" : avatar.skin;
  const skinShadow = shadeHex(skin, -22);
  const { cx, y, w, top } = f;

  // tight areas get strain lines so users *see* a poor fit, not just read it
  const strain = looks.flatMap((l) =>
    l.size && showFit
      ? fitReport(avatar, l.size, l.type, l.fit).filter((r) => r.verdict === "tight").map((r) => ({ area: r.area, look: l }))
      : []
  );
  const areaY = { bust: y.bust + 4, waist: y.waist, hips: y.hip };
  const areaW = { bust: w.bust, waist: w.waist, hips: w.hip };

  return (
    <svg viewBox="0 0 300 600" className={className} role="img" aria-label="Size preview figure">
      <defs>
        <linearGradient id={`skin-${id}`} x1="0" x2="1">
          <stop offset="0" stopColor={skinShadow} />
          <stop offset=".35" stopColor={skin} />
          <stop offset=".7" stopColor={skin} />
          <stop offset="1" stopColor={skinShadow} />
        </linearGradient>
        <linearGradient id={`fold-${id}`} x1="0" x2="1">
          <stop offset="0" stopColor="#000" stopOpacity=".28" />
          <stop offset=".22" stopColor="#000" stopOpacity="0" />
          <stop offset=".55" stopColor="#fff" stopOpacity=".12" />
          <stop offset=".8" stopColor="#000" stopOpacity="0" />
          <stop offset="1" stopColor="#000" stopOpacity=".3" />
        </linearGradient>
        <radialGradient id={`floor-${id}`}>
          <stop offset="0" stopColor="#000" stopOpacity=".22" />
          <stop offset="1" stopColor="#000" stopOpacity="0" />
        </radialGradient>
      </defs>

      <ellipse cx={cx} cy={y.floor + 4} rx={w.hip * 1.6} ry={9} fill={`url(#floor-${id})`} />

      {/* body */}
      <g fill={`url(#skin-${id})`} opacity={ghost ? 0.9 : 1}>
        <path d={body.armL} />
        <path d={body.armR} />
        <path d={body.legL} />
        <path d={body.legR} />
        <rect x={cx - w.neck} y={y.chin - 6} width={w.neck * 2} height={y.neck - y.chin + 14} rx={w.neck * 0.6} />
        <path d={body.torso} />
        <ellipse cx={cx} cy={top + f.H * 0.062} rx={w.head * 0.86} ry={f.H * 0.062} />
      </g>
      {!ghost && (
        <>
          <Hair f={f} a={avatar} color="#1a1210" />
          <g opacity=".55" fill="none" stroke={skinShadow} strokeWidth="1.2" strokeLinecap="round">
            <path d={`M${cx - w.head * 0.35},${top + f.H * 0.06} q4,-2 8,0`} />
            <path d={`M${cx + w.head * 0.35 - 8},${top + f.H * 0.06} q4,-2 8,0`} />
            <path d={`M${cx - 5},${top + f.H * 0.098} q5,3 10,0`} />
          </g>
        </>
      )}

      {/* neutral base layer (tank + bike shorts) so the avatar is always dressed */}
      {!ghost && (
        <g fill="#2b2b30">
          {garmentShapes(f, "shorts", null, "slim").paths.map((p, j) => (
            <path key={j} d={p.d} />
          ))}
          <path
            d={smooth([
              ...([[cx + w.neck + 5, y.neck + 4], [cx + w.bust * 0.78, y.shoulder + 8], [cx + w.bust + 1, y.bust + 4], [cx + w.waist + 1, y.waist], [cx + w.hip + 1, y.hip - 6]] as Pt[]),
              ...mirror(cx, [[cx + w.neck + 5, y.neck + 4], [cx + w.bust * 0.78, y.shoulder + 8], [cx + w.bust + 1, y.bust + 4], [cx + w.waist + 1, y.waist], [cx + w.hip + 1, y.hip - 6]] as Pt[]),
              [cx - w.neck, y.neck + 16], [cx, y.neck + 20], [cx + w.neck, y.neck + 16],
            ])}
          />
        </g>
      )}

      {/* garments */}
      {looks.map((l, i) => {
        const g = garmentShapes(f, l.type, l.size, l.fit);
        const detail = isLight(l.color) ? "rgba(0,0,0,.28)" : "rgba(255,255,255,.35)";
        return (
          <g key={`${l.type}-${i}`}>
            {g.hood && <path d={g.hood} fill={shadeHex(l.color, -18)} />}
            {g.paths.map((p, j) => (
              <g key={j}>
                <path d={p.d} fill={p.shade ? shadeHex(l.color, -Math.round(p.shade * 120)) : l.color} />
                <path d={p.d} fill={`url(#fold-${id})`} />
              </g>
            ))}
            <g fill="none" stroke={detail} strokeWidth="1.1" strokeLinecap="round">
              {g.details.map((d, j) => (
                <path key={j} d={d} />
              ))}
            </g>
          </g>
        );
      })}

      {/* fit strain indicators */}
      {strain.map((s, i) => {
        const yy = areaY[s.area];
        const ww = areaW[s.area];
        return (
          <g key={i} stroke="#ff2d55" strokeWidth="1.4" strokeLinecap="round" opacity=".9">
            {[-0.55, -0.15, 0.25].map((k, j) => (
              <path key={j} d={`M${cx + k * ww},${yy - 6} l${ww * 0.22},5`} />
            ))}
            <circle cx={cx + ww + 14} cy={yy} r={4} fill="#ff2d55" className="animate-pulse" />
          </g>
        );
      })}
    </svg>
  );
}

/** Product artwork: the garment on a ghost mannequin over a tinted backdrop. Fully offline. */
export function GarmentArt({ type, color, fit = "regular", className, plain = false }: { type: GarmentType; color: string; fit?: Fit; className?: string; plain?: boolean }) {
  const dress = { height_cm: 176, bust_cm: 90, waist_cm: 70, hips_cm: 98, shape: "Hourglass", skin: "#e9e4da", hair: "short" as const, frame: "feminine" as const };
  const lower = ["trousers", "shorts", "skirt"].includes(type);
  const vb = lower ? "40 210 220 390" : type === "dress" || type === "set" ? "20 40 260 520" : "30 40 240 300";
  const looks: Look[] = [{ type, color, size: "M", fit }];
  return (
    <div className={className} style={plain ? undefined : { background: `radial-gradient(120% 90% at 30% 10%, ${shadeHex(color, 70)}55 0%, ${color}22 45%, rgb(var(--surface-2)) 100%)` }}>
      <svg viewBox={vb} className="h-full w-full" preserveAspectRatio="xMidYMid meet" aria-hidden="true">
        <AvatarFigureInner avatar={dress} looks={looks} />
      </svg>
    </div>
  );
}

function AvatarFigureInner({ avatar, looks }: { avatar: Avatar; looks: Look[] }) {
  // render the figure's <g> contents inside an outer cropped svg
  return (
    <svg viewBox="0 0 300 600" x="0" y="0" width="300" height="600">
      <AvatarFigure avatar={avatar} looks={looks} ghost showFit={false} />
    </svg>
  );
}
