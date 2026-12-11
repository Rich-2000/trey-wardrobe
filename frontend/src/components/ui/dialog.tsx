"use client";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { cn } from "@/lib/format";
import { useVisualViewport } from "@/lib/hooks";

/** Full-screen layer that centres a dialog card in the part of the screen the user can actually see.
 *  On phones it follows the visual viewport, so the card moves up above the keyboard instead of
 *  being hidden under it. Use it for every modal; drawers (bag, menu) stay as drawers. */
export function DialogLayer({ open = true, className, children }: { open?: boolean; className?: string; children: React.ReactNode }) {
  const vv = useVisualViewport(open);
  return (
    <div className={cn("dialog-layer", className)} style={vv ? { top: vv.top, height: vv.height, bottom: "auto" } : undefined}>
      {children}
    </div>
  );
}

/** Pop-in used by centred dialogs (the iOS / Material 3 pattern: fade and a small scale, no slide from the bottom). */
export const dialogMotion = {
  initial: { opacity: 0, scale: 0.96, y: 8 },
  animate: { opacity: 1, scale: 1, y: 0 },
  exit: { opacity: 0, scale: 0.97, y: 6 },
  transition: { type: "spring" as const, damping: 30, stiffness: 380, mass: 0.7 },
};

/** Renders overlays at the end of <body>. Fixed elements inside an animated (transformed) or
 *  blurred parent are positioned against that parent instead of the screen, which pushes
 *  dialogs off-centre and leaves the backdrop short of the top; a portal avoids that everywhere. */
export function Portal({ children }: { children: React.ReactNode }) {
  const [el, setEl] = useState<HTMLElement | null>(null);
  useEffect(() => setEl(document.body), []);
  return el ? createPortal(children, el) : null;
}
