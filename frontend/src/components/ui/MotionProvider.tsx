"use client";
import { MotionConfig } from "framer-motion";

/** Every Framer Motion animation follows the device's "reduce motion" setting. */
export function MotionProvider({ children }: { children: React.ReactNode }) {
  return <MotionConfig reducedMotion="user">{children}</MotionConfig>;
}
