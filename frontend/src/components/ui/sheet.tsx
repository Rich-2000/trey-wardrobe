"use client";
import { useDragControls, type PanInfo } from "framer-motion";
import { cn } from "@/lib/format";

/** Drag-down-to-close for bottom sheets on phones.
 *  Dragging starts only from the grab handle, so scrolling the sheet's content still works. */
export function useSheetDrag(onClose: () => void) {
  const controls = useDragControls();
  const motionProps = {
    drag: "y" as const,
    dragListener: false,
    dragControls: controls,
    dragConstraints: { top: 0, bottom: 0 },
    dragElastic: { top: 0, bottom: 0.7 },
    onDragEnd: (_: unknown, info: PanInfo) => {
      if (info.offset.y > 110 || info.velocity.y > 650) onClose();
    },
  };
  const handleProps = {
    onPointerDown: (e: React.PointerEvent) => controls.start(e),
  };
  return { motionProps, handleProps };
}

/** The little bar at the top of a bottom sheet. Hidden from 640px up, where sheets become centred dialogs. */
export function SheetHandle({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div {...props} aria-hidden className={cn("flex h-6 cursor-grab touch-none items-center justify-center active:cursor-grabbing sm:hidden", className)}>
      <span className="h-1.5 w-10 rounded-full bg-fg/15" />
    </div>
  );
}
