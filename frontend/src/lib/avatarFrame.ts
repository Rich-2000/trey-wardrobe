/**
 * Automatic body frame for the size-preview avatar.
 *
 * Rules (pure functions, no React, so they are easy to test):
 * - Menswear shows on a masculine frame, womenswear on a feminine frame; unisex keeps
 *   whatever the shopper is already seeing (no flicker when browsing unisex pieces).
 * - Once the shopper picks a frame themselves, that choice always wins until they pick
 *   "Auto" again or reset the avatar.
 * - If the shopper has not entered their own measurements yet, switching also swaps in a
 *   realistic default body for that frame (a man is not shown with hourglass hips).
 *   If they have entered measurements, only the frame changes: their numbers are their body.
 */
import { classifyShape } from "./fit";
import type { Avatar, Gender, Product } from "./types";

export type Frame = Avatar["frame"];
export type FrameSource = "auto" | "user";

type BodyPreset = Pick<Avatar, "height_cm" | "bust_cm" | "waist_cm" | "hips_cm" | "hair">;

export const FRAME_PRESETS: Record<Frame, BodyPreset> = {
  feminine: { height_cm: 168, bust_cm: 92, waist_cm: 74, hips_cm: 100, hair: "long" },
  masculine: { height_cm: 178, bust_cm: 98, waist_cm: 84, hips_cm: 97, hair: "short" },
};

/** Which frame suits a piece; null means "no preference" (unisex or unknown). */
export function frameForGender(gender: Gender | null | undefined): Frame | null {
  if (gender === "men") return "masculine";
  if (gender === "women") return "feminine";
  return null;
}

/**
 * The gender an outfit should be previewed for. Unisex pieces are ignored; if gendered
 * pieces disagree, the first piece in priority order (pass the main garment first) decides.
 */
export function outfitGender(pieces: Array<Pick<Product, "gender"> | null | undefined>): Gender | null {
  const gendered = pieces.filter((p): p is Pick<Product, "gender"> => !!p && p.gender !== "unisex");
  return gendered[0]?.gender ?? null;
}

export interface FrameState {
  avatar: Avatar;
  frameSource: FrameSource;
  measured: boolean;
}

/** The avatar change to apply for this piece, or null when nothing should change. */
export function autoFramePatch(state: FrameState, gender: Gender | null | undefined): Partial<Avatar> | null {
  if (state.frameSource === "user") return null;
  const target = frameForGender(gender);
  if (!target || target === state.avatar.frame) return null;

  if (!state.measured) {
    const preset = FRAME_PRESETS[target];
    return { ...preset, frame: target, shape: classifyShape(preset.bust_cm, preset.waist_cm, preset.hips_cm) };
  }
  // Keep the shopper's measurements; only swap the hair if it is still the other frame's default.
  const hair = state.avatar.hair === FRAME_PRESETS[state.avatar.frame].hair ? FRAME_PRESETS[target].hair : state.avatar.hair;
  return { frame: target, hair };
}

const MEASUREMENT_KEYS = ["height_cm", "bust_cm", "waist_cm", "hips_cm"] as const;

/** True when a patch changes the shopper's body measurements (not just looks). */
export function touchesMeasurements(patch: Partial<Avatar>): boolean {
  return MEASUREMENT_KEYS.some((k) => k in patch);
}
