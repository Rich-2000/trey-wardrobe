/**
 * Body-shape analysis, size recommendation and the parametric figure geometry
 * that drives the live try-on avatar. Everything is computed client-side in
 * real time (no uploads, no photos), so it works offline and keeps users' body
 * data private on their device unless they choose to share it with an order.
 */
import type { Avatar, BodyShape, Fit, GarmentType } from "./types";

// Garment measurements (cm) per size label. Numeric sizes are waist inches.
export const SIZE_CHART: Record<string, { bust: number; waist: number; hips: number }> = {
  XS: { bust: 82, waist: 66, hips: 88 },
  S: { bust: 88, waist: 72, hips: 94 },
  M: { bust: 96, waist: 80, hips: 102 },
  L: { bust: 104, waist: 88, hips: 110 },
  XL: { bust: 112, waist: 96, hips: 118 },
  XXL: { bust: 120, waist: 104, hips: 126 },
};
for (const w of [26, 28, 30, 32, 34, 36, 38, 40, 42]) {
  const waist = Math.round(w * 2.54);
  SIZE_CHART[String(w)] = { bust: waist + 20, waist, hips: waist + 22 };
}

/** EU shoe sizes with UK equivalent and foot length (cm). */
export const SHOE_CHART: [string, string, number][] = [
  ["36", "3.5", 23], ["37", "4", 23.5], ["38", "5", 24.2], ["39", "6", 25], ["40", "6.5", 25.5], ["41", "7.5", 26.2], ["42", "8", 27], ["43", "9", 27.7], ["44", "9.5", 28.3], ["45", "10.5", 29],
];

export const FIT_EASE: Record<Fit, number> = { slim: 0.02, regular: 0.07, oversized: 0.16 };

export function classifyShape(bust: number, waist: number, hips: number): BodyShape {
  const bh = bust - hips;
  const hb = hips - bust;
  const waistDefined = bust - waist >= 18 || hips - waist >= 23;
  if (Math.abs(bh) <= 5 && waistDefined) return "Hourglass";
  if (hb > 5 && hips - waist >= 18) return "Pear";
  if (bh > 5) return "Inverted triangle";
  if (waist >= bust * 0.88 && waist >= hips * 0.85) return "Apple";
  return "Rectangle";
}

export const SHAPE_TIPS: Record<string, string> = {
  Hourglass: "Balanced shoulders and hips with a defined waist: wrap dresses, belted shirts and high-rise trousers shine on you.",
  Pear: "Hips wider than the bust: A-line skirts, structured shoulders and bolder tops balance your silhouette.",
  "Inverted triangle": "Shoulders broader than hips: wide-leg trousers, pleated skirts and V-necks create balance.",
  Apple: "Fuller mid-section: flowing shirt dresses, straight-cut jackets and open layers flatter beautifully.",
  Rectangle: "Straight up-and-down frame: oversized tees, co-ord sets and layered looks add shape and movement.",
};

const AREAS: Record<GarmentType, ("bust" | "waist" | "hips")[]> = {
  tshirt: ["bust", "waist"], shirt: ["bust", "waist"], hoodie: ["bust", "waist"], jacket: ["bust", "waist"],
  dress: ["bust", "waist", "hips"], skirt: ["waist", "hips"], trousers: ["waist", "hips"], shorts: ["waist", "hips"],
  set: ["bust", "waist", "hips"], accessory: [],
};

export type FitVerdict = "tight" | "fitted" | "relaxed" | "loose";
export interface FitArea { area: "bust" | "waist" | "hips"; ratio: number; verdict: FitVerdict }

export function fitReport(a: Pick<Avatar, "bust_cm" | "waist_cm" | "hips_cm">, size: string, garment: GarmentType, fit: Fit): FitArea[] {
  const chart = SIZE_CHART[size];
  if (!chart) return [];
  const ease = FIT_EASE[fit];
  const body = { bust: a.bust_cm, waist: a.waist_cm, hips: a.hips_cm };
  return AREAS[garment].map((area) => {
    // elastic/relaxed waists on dresses & tops shouldn't fail the fit on waist alone
    const r = (chart[area] * (1 + ease)) / body[area];
    const verdict: FitVerdict = r < 0.98 ? "tight" : r < 1.1 ? "fitted" : r < 1.24 ? "relaxed" : "loose";
    return { area, ratio: r, verdict };
  });
}

export function recommendSize(a: Pick<Avatar, "bust_cm" | "waist_cm" | "hips_cm">, sizes: string[], garment: GarmentType, fit: Fit): string | null {
  if (garment === "accessory") return null; // shoes & accessories don't use body measurements
  const valid = sizes.filter((s) => SIZE_CHART[s]);
  if (!valid.length) return sizes[0] ?? null;
  let best: string | null = null;
  let bestScore = Infinity;
  for (const s of valid) {
    const rep = fitReport(a, s, garment, fit);
    if (!rep.length) return valid[0];
    // penalise tightness much more than looseness
    const score = rep.reduce((acc, r) => acc + (r.ratio < 1 ? (1 - r.ratio) * 6 : (r.ratio - 1.06) ** 2 * 2), 0);
    if (score < bestScore) { bestScore = score; best = s; }
  }
  return best;
}

/** Turn free text like "I'm 5'6, curvy with wide hips, usually a size M" into a body profile. */
export function parseDescription(text: string, base: Avatar): { avatar: Avatar; notes: string[] } {
  const t = text.toLowerCase();
  const a = { ...base };
  const notes: string[] = [];
  const cm = t.match(/(\d{3})\s*cm/);
  const ft = t.match(/(\d)\s*(?:'|ft|foot|feet)\s*(\d{1,2})?/);
  if (cm) { a.height_cm = clamp(+cm[1], 130, 210); notes.push(`Height ${a.height_cm} cm`); }
  else if (ft) { a.height_cm = clamp(Math.round(+ft[1] * 30.48 + (+(ft[2] ?? 0)) * 2.54), 130, 210); notes.push(`Height ≈ ${a.height_cm} cm`); }

  const size = t.match(/\bsize\s*(xxl|xl|xs|s|m|l|\d{2})\b/) || t.match(/\b(xxl|xl|xs)\b/);
  if (size) {
    const chart = SIZE_CHART[size[1].toUpperCase()];
    if (chart) {
      a.bust_cm = chart.bust - 4; a.waist_cm = chart.waist - 4; a.hips_cm = chart.hips - 4;
      notes.push(`Starting from size ${size[1].toUpperCase()}`);
    }
  }
  const m = (re: RegExp) => re.test(t);
  if (m(/\b(man|male|guy|masculine|he\/him)\b/)) { a.frame = "masculine"; a.hair = "short"; notes.push("Masculine frame"); }
  if (m(/\b(woman|female|lady|girl|feminine|she\/her)\b/)) { a.frame = "feminine"; notes.push("Feminine frame"); }
  if (m(/curvy|thick|hourglass/)) { a.hips_cm += 6; a.bust_cm += 4; a.waist_cm -= 2; notes.push("Curvier hips and bust"); }
  if (m(/wide hips|big hips|pear/)) { a.hips_cm += 8; notes.push("Wider hips"); }
  if (m(/broad shoulders|wide shoulders|muscular|athletic/)) { a.bust_cm += 6; a.hips_cm -= 2; notes.push("Broader upper body"); }
  if (m(/slim|skinny|petite|lean/)) { a.bust_cm -= 4; a.waist_cm -= 4; a.hips_cm -= 4; notes.push("Slimmer frame"); }
  if (m(/plus[- ]?size|big|belly|tummy|full figure/)) { a.waist_cm += 10; a.bust_cm += 6; a.hips_cm += 6; notes.push("Fuller figure"); }
  if (m(/tall/) && !cm && !ft) { a.height_cm = Math.max(a.height_cm, 180); notes.push("Tall"); }
  if (m(/short|petite/) && !cm && !ft) { a.height_cm = Math.min(a.height_cm, 158); }
  if (m(/locs|dreads/)) a.hair = "locs";
  else if (m(/bun/)) a.hair = "bun";
  else if (m(/long hair|braids/)) a.hair = "long";
  else if (m(/short hair|bald|low cut|fade/)) a.hair = "short";
  if (m(/dark skin|deep skin/)) a.skin = "#4a2c1d";
  if (m(/light skin|fair/)) a.skin = "#d8a47f";

  a.bust_cm = clamp(a.bust_cm, 66, 150); a.waist_cm = clamp(a.waist_cm, 54, 150); a.hips_cm = clamp(a.hips_cm, 70, 160);
  a.shape = classifyShape(a.bust_cm, a.waist_cm, a.hips_cm);
  return { avatar: a, notes };
}

export const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

// ---------------------------------------------------------------------------
// Figure geometry (SVG viewBox 0 0 300 600)
// ---------------------------------------------------------------------------
export type Pt = [number, number];

export interface Figure {
  cx: number; top: number; H: number; ppc: number;
  y: { chin: number; neck: number; shoulder: number; bust: number; waist: number; hip: number; crotch: number; thigh: number; knee: number; calf: number; ankle: number; floor: number; elbow: number; wrist: number };
  w: { head: number; neck: number; shoulder: number; bust: number; waist: number; hip: number; thigh: number; knee: number; calf: number; ankle: number; arm: number; legOffset: number; armX: number };
}

const FLOOR = 580;
const PPC = 545 / 200; // fixed px-per-cm so height differences are visible

export function buildFigure(a: Pick<Avatar, "height_cm" | "bust_cm" | "waist_cm" | "hips_cm" | "frame">): Figure {
  const H = a.height_cm * PPC;
  const top = FLOOR - H;
  const Y = (f: number) => top + H * f;
  const half = (circ: number) => (circ / 2.85 / 2) * PPC; // circumference -> half front width
  const masc = a.frame === "masculine";
  const bust = half(a.bust_cm) * (masc ? 1.04 : 1);
  const waist = half(a.waist_cm);
  const hip = half(a.hips_cm) * (masc ? 0.95 : 1.02);
  const shoulder = Math.max(bust * (masc ? 1.22 : 1.1), H * (masc ? 0.118 : 0.104));
  const legOffset = hip * 0.47;
  return {
    cx: 150, top, H, ppc: PPC,
    y: {
      chin: Y(0.118), neck: Y(0.145), shoulder: Y(0.182), bust: Y(0.265), waist: Y(0.385), hip: Y(0.49),
      crotch: Y(0.525), thigh: Y(0.6), knee: Y(0.725), calf: Y(0.81), ankle: Y(0.955), floor: FLOOR,
      elbow: Y(0.385), wrist: Y(0.5),
    },
    w: {
      head: H * 0.054, neck: H * (masc ? 0.026 : 0.022), shoulder, bust, waist, hip,
      thigh: hip * 0.54, knee: H * 0.03, calf: H * 0.034, ankle: H * 0.017,
      arm: H * (masc ? 0.03 : 0.026), legOffset, armX: Math.max(bust, hip * 0.92, waist) + H * 0.035,
    },
  };
}

/** Closed Catmull-Rom spline through points -> smooth SVG path. */
export function smooth(points: Pt[], closed = true, tension = 0.5): string {
  if (points.length < 2) return "";
  const p = closed ? [points[points.length - 1], ...points, points[0], points[1]] : [points[0], ...points, points[points.length - 1]];
  let d = `M${points[0][0].toFixed(1)},${points[0][1].toFixed(1)}`;
  for (let i = 1; i < p.length - 2; i++) {
    const [p0, p1, p2, p3] = [p[i - 1], p[i], p[i + 1], p[i + 2]];
    const c1: Pt = [p1[0] + ((p2[0] - p0[0]) / 6) * tension * 2, p1[1] + ((p2[1] - p0[1]) / 6) * tension * 2];
    const c2: Pt = [p2[0] - ((p3[0] - p1[0]) / 6) * tension * 2, p2[1] - ((p3[1] - p1[1]) / 6) * tension * 2];
    d += ` C${c1[0].toFixed(1)},${c1[1].toFixed(1)} ${c2[0].toFixed(1)},${c2[1].toFixed(1)} ${p2[0].toFixed(1)},${p2[1].toFixed(1)}`;
  }
  return closed ? d + " Z" : d;
}

export const mirror = (cx: number, pts: Pt[]): Pt[] => pts.map(([x, y]) => [2 * cx - x, y] as Pt).reverse();

export function bodyPaths(f: Figure) {
  const { cx, y, w } = f;
  const right: Pt[] = [
    [cx + w.neck, y.neck], [cx + w.shoulder * 0.55, y.shoulder - 3], [cx + w.shoulder, y.shoulder + 6],
    [cx + w.bust, y.bust], [cx + w.waist, y.waist], [cx + w.hip, y.hip], [cx + w.hip * 0.9, y.crotch],
  ];
  const torso = smooth([...right, ...mirror(cx, right)]);
  const leg = (side: 1 | -1) => {
    const lx = cx + side * w.legOffset;
    const pts: Pt[] = [
      [cx + side * w.hip * 0.98, y.hip + 4], [lx + side * w.thigh, y.thigh], [lx + side * w.knee * 1.15, y.knee],
      [lx + side * w.calf, y.calf], [lx + side * w.ankle, y.ankle], [lx + side * w.ankle * 1.6, y.floor - 2],
      [lx - side * w.ankle * 0.9, y.floor - 1], [lx - side * w.ankle, y.ankle], [lx - side * w.calf * 0.8, y.calf],
      [lx - side * w.knee * 0.9, y.knee], [lx - side * w.thigh * 0.85, y.thigh], [cx + side * 1, y.crotch + 2],
    ];
    return smooth(side === 1 ? pts : pts.reverse());
  };
  const arm = (side: 1 | -1) => {
    const ax = cx + side * w.armX;
    const pts: Pt[] = [
      [cx + side * (w.shoulder - 2), y.shoulder + 2], [cx + side * (w.shoulder + w.arm * 0.6), y.shoulder + 14],
      [ax + side * w.arm * 0.95, y.elbow], [ax + side * w.arm * 0.7, y.wrist], [ax + side * w.arm * 0.9, y.wrist + f.H * 0.05],
      [ax, y.wrist + f.H * 0.068], [ax - side * w.arm * 0.8, y.wrist + f.H * 0.045], [ax - side * w.arm * 0.6, y.wrist],
      [ax - side * w.arm * 0.75, y.elbow], [cx + side * (w.bust - 2), y.shoulder + 26],
    ];
    return smooth(side === 1 ? pts : pts.reverse());
  };
  return { torso, legL: leg(-1), legR: leg(1), armL: arm(-1), armR: arm(1) };
}

// ---------------- garments ----------------
const SLEEVE: Partial<Record<GarmentType, number>> = { tshirt: 0.32, shirt: 0.92, hoodie: 0.98, jacket: 1, set: 0.34, dress: 0.18 };

function widen(bodyHalf: number, size: string | null, area: "bust" | "waist" | "hips", fit: Fit, f: Figure) {
  const chart = size ? SIZE_CHART[size] : null;
  const ease = FIT_EASE[fit];
  if (!chart) return bodyHalf * (1 + ease) + 2;
  const garmentHalf = ((chart[area] * (1 + ease)) / 2.85 / 2) * f.ppc;
  return Math.max(bodyHalf + 1.5, garmentHalf); // fabric never drawn inside the body
}

export interface GarmentShapes { paths: { d: string; shade?: number }[]; details: string[]; hood?: string }

export function garmentShapes(f: Figure, type: GarmentType, size: string | null, fit: Fit): GarmentShapes {
  const { cx, y, w, H } = f;
  const bust = widen(w.bust, size, "bust", fit, f);
  const waist = widen(w.waist, size, "waist", fit, f);
  const hip = widen(w.hip, size, "hips", fit, f);
  const sh = w.shoulder + (fit === "oversized" ? 7 : 3);
  const paths: GarmentShapes["paths"] = [];
  const details: string[] = [];
  let hood: string | undefined;

  const top = (hemF: number, neckDrop = 10) => {
    const hemY = f.top + H * hemF;
    const loose = Math.max(bust, hip * 0.98, waist) ;
    const hemW = type === "tshirt" || type === "hoodie" || fit === "oversized" ? Math.max(loose, hip + 2) : Math.max(hip + 2, waist + 4);
    const right: Pt[] = [
      [cx + w.neck + 4, y.neck - 1], [cx + sh * 0.6, y.shoulder - 4], [cx + sh, y.shoulder + 5],
      [cx + bust, y.bust + 4], [cx + Math.max(waist, fit === "oversized" ? bust : waist), y.waist],
      [cx + hemW, hemY - 4], [cx + hemW * 0.96, hemY],
    ];
    const left = mirror(cx, right);
    paths.push({ d: smooth([...right, ...left, [cx - w.neck * 0.6, y.neck + neckDrop * 0.6], [cx, y.neck + neckDrop], [cx + w.neck * 0.6, y.neck + neckDrop * 0.6]]) });
    return hemY;
  };
  const sleeves = (len: number) => {
    for (const side of [1, -1] as const) {
      const ax = cx + side * w.armX;
      const endY = y.shoulder + (y.wrist - y.shoulder) * len;
      const t = (endY - y.shoulder) / (y.wrist - y.shoulder);
      const endX = cx + side * (w.shoulder + (w.armX - w.shoulder) * Math.min(1, t * 1.1));
      const sw = w.arm * (fit === "oversized" ? 1.7 : 1.35);
      const pts: Pt[] = [
        [cx + side * (sh - 6), y.shoulder - 2], [cx + side * (sh + sw * 0.5), y.shoulder + 10],
        [endX + side * sw * 0.95, endY], [endX - side * sw * 0.9, endY + 2], [cx + side * (bust - 3), Math.min(y.shoulder + 34, endY - 2)],
      ];
      if (len > 0.6) pts.splice(2, 0, [ax + side * sw, y.elbow]);
      paths.push({ d: smooth(side === 1 ? pts : pts.reverse()), shade: 0.08 });
    }
  };
  const bottoms = (endF: number, flare = 0) => {
    const endY = f.top + H * endF;
    for (const side of [1, -1] as const) {
      const lx = cx + side * w.legOffset;
      const legW = (yy: number) => {
        // interpolate body leg widths
        const tw = w.thigh, kw = w.knee * 1.2, aw = w.ankle * 1.4;
        if (yy <= y.thigh) return tw;
        if (yy <= y.knee) return tw + ((kw - tw) * (yy - y.thigh)) / (y.knee - y.thigh);
        return kw + ((aw - kw) * (yy - y.knee)) / (y.ankle - y.knee);
      };
      const ease = fit === "oversized" ? 1.45 : fit === "slim" ? 1.08 : 1.25;
      const ew = Math.max(legW(endY) * ease + flare, legW(endY) + 3);
      const tw = Math.max(legW(y.thigh) * ease, w.thigh + 3);
      const pts: Pt[] = [
        [cx, y.waist - 2], [cx + side * waist, y.waist - 2], [cx + side * hip, y.hip], [lx + side * tw, y.thigh],
        [lx + side * ew, endY], [lx - side * ew * 0.85, endY], [lx - side * tw * 0.8, y.thigh], [cx + side * 0.5, y.crotch + 4],
      ];
      paths.push({ d: smooth(side === 1 ? pts : pts.reverse()) });
    }
    details.push(`M${cx - waist},${y.waist + 5} Q${cx},${y.waist + 8} ${cx + waist},${y.waist + 5}`);
    details.push(`M${cx},${y.waist + 6} L${cx},${y.crotch - 6}`);
  };
  const skirt = (startY: number, endF: number, flareK: number) => {
    const endY = f.top + H * endF;
    const fl = hip * flareK;
    const right: Pt[] = [[cx + waist, startY], [cx + hip, y.hip], [cx + fl, endY - 6], [cx + fl * 0.97, endY]];
    paths.push({ d: smooth([...right, ...mirror(cx, right)]) });
    // pleats / folds
    for (let i = -2; i <= 2; i++) details.push(`M${cx + i * hip * 0.3},${y.hip + 8} L${cx + i * fl * 0.42},${endY - 4}`);
  };

  switch (type) {
    case "tshirt": sleeves(SLEEVE.tshirt!); top(fit === "slim" ? 0.47 : 0.52, 9); break;
    case "shirt": {
      sleeves(fit === "oversized" ? 0.36 : SLEEVE.shirt!); const hem = top(0.535, 14);
      details.push(`M${cx},${y.neck + 12} L${cx},${hem - 2}`);
      for (let i = 0; i < 6; i++) details.push(`M${cx + 3.5},${y.neck + 22 + i * ((hem - y.neck - 30) / 5)} m-1.5,0 a1.5,1.5 0 1,0 3,0 a1.5,1.5 0 1,0 -3,0`);
      details.push(`M${cx - w.neck - 4},${y.neck - 1} L${cx - 2},${y.neck + 14} L${cx - w.neck * 1.9},${y.neck + 9} Z`, `M${cx + w.neck + 4},${y.neck - 1} L${cx + 2},${y.neck + 14} L${cx + w.neck * 1.9},${y.neck + 9} Z`);
      break;
    }
    case "hoodie": {
      sleeves(SLEEVE.hoodie!); const hem = top(0.53, 6);
      hood = smooth([[cx - w.neck - 10, y.neck + 2], [cx - w.head * 1.15, y.chin - 4], [cx - w.head * 0.9, y.chin - H * 0.07], [cx, y.chin - H * 0.035], [cx + w.head * 0.9, y.chin - H * 0.07], [cx + w.head * 1.15, y.chin - 4], [cx + w.neck + 10, y.neck + 2], [cx, y.neck + 10]]);
      details.push(`M${cx - bust * 0.55},${y.waist + 6} L${cx + bust * 0.55},${y.waist + 6} L${cx + bust * 0.45},${hem - 14} L${cx - bust * 0.45},${hem - 14} Z`);
      details.push(`M${cx - 4},${y.neck + 8} L${cx - 6},${y.bust - 4}`, `M${cx + 4},${y.neck + 8} L${cx + 6},${y.bust - 4}`);
      details.push(`M${cx - hip},${hem - 6} L${cx + hip},${hem - 6}`);
      break;
    }
    case "jacket": {
      sleeves(SLEEVE.jacket!); const hem = top(0.515, 20);
      details.push(`M${cx},${y.neck + 18} L${cx},${hem}`);
      details.push(`M${cx - w.neck - 4},${y.neck} L${cx - 3},${y.bust} L${cx - w.neck * 2.6},${y.shoulder + 14} Z`, `M${cx + w.neck + 4},${y.neck} L${cx + 3},${y.bust} L${cx + w.neck * 2.6},${y.shoulder + 14} Z`);
      details.push(`M${cx - bust * 0.75},${y.waist + 10} h${bust * 0.45} v14 h-${bust * 0.45} Z`, `M${cx + bust * 0.3},${y.waist + 10} h${bust * 0.45} v14 h-${bust * 0.45} Z`);
      details.push(`M${cx - bust * 0.72},${y.bust - 6} h${bust * 0.4} v11 h-${bust * 0.4} Z`, `M${cx + bust * 0.32},${y.bust - 6} h${bust * 0.4} v11 h-${bust * 0.4} Z`);
      break;
    }
    case "dress": {
      const sk = fit === "slim" ? 1.05 : 1.32;
      skirt(y.waist - 2, fit === "slim" ? 0.74 : 0.7, sk);
      const right: Pt[] = [[cx + w.neck + 6, y.neck + 2], [cx + w.shoulder * 0.72, y.shoulder + 1], [cx + bust, y.bust + 6], [cx + waist, y.waist + 2]];
      paths.push({ d: smooth([...right, ...mirror(cx, right), [cx - w.neck, y.bust - 10], [cx, y.bust - 2], [cx + w.neck, y.bust - 10]]) });
      if (fit !== "slim") sleeves(SLEEVE.dress!);
      details.push(`M${cx - waist - 1},${y.waist} Q${cx},${y.waist + 6} ${cx + waist + 1},${y.waist}`);
      details.push(`M${cx + waist * 0.3},${y.waist + 2} q10,18 4,34`);
      break;
    }
    case "skirt": skirt(y.waist - 2, 0.665, 1.42); details.push(`M${cx - waist},${y.waist + 4} L${cx + waist},${y.waist + 4}`); break;
    case "trousers": bottoms(0.955, fit === "oversized" ? 4 : 0); break;
    case "shorts": bottoms(0.635, 3); break;
    case "set": bottoms(0.955, 2); sleeves(SLEEVE.set!); top(0.52, 13); details.push(`M${cx},${y.neck + 12} L${cx},${f.top + H * 0.5}`); break;
    case "accessory": break;
  }
  return { paths, details, hood };
}
