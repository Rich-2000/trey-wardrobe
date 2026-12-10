"use client";
import { useEffect, useRef, useState } from "react";
import { imgSrc, imgSrcSet } from "@/lib/api";
import { cn } from "@/lib/format";
import type { Fit, GarmentType } from "@/lib/types";
import { GarmentArt } from "./AvatarFigure";

/** Product photo with responsive sources, a shimmer placeholder and a soft fade-in.
 *  If the photo can't load (offline, removed), a neutral garment illustration is shown instead. */
export function ProductVisual({
  image, type, color, fit, alt, className, sizes = "(min-width:1024px) 25vw, 50vw", priority = false,
}: { image?: string | null; type: GarmentType; color: string; fit?: Fit; alt: string; className?: string; sizes?: string; priority?: boolean }) {
  const [failed, setFailed] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const ref = useRef<HTMLImageElement>(null);
  useEffect(() => { setFailed(false); setLoaded(false); }, [image]);
  useEffect(() => { if (ref.current?.complete && ref.current.naturalWidth) setLoaded(true); }, [image]);

  if (image && !failed) {
    return (
      <span className="relative block h-full w-full overflow-hidden bg-surface-2">
        {!loaded && <span className="skeleton absolute inset-0 !rounded-none" />}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          ref={ref}
          src={imgSrc(image, 800)}
          srcSet={imgSrcSet(image)}
          sizes={sizes}
          alt={alt}
          loading={priority ? "eager" : "lazy"}
          decoding="async"
          onLoad={() => setLoaded(true)}
          onError={() => setFailed(true)}
          className={cn("h-full w-full object-cover transition-[opacity,transform,filter] duration-700 ease-sv", loaded ? "scale-100 opacity-100 blur-0" : "scale-[1.03] opacity-0 blur-sm", className)}
        />
      </span>
    );
  }
  return <GarmentArt type={type} color={color || "#d9d4c7"} fit={fit} className={cn("h-full w-full", className)} />;
}

/** Plain responsive photo (hero, tiles, editorial). */
export function Photo({ src, alt, className, sizes = "100vw", priority = false }: { src: string; alt: string; className?: string; sizes?: string; priority?: boolean }) {
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);
  const ref = useRef<HTMLImageElement>(null);
  useEffect(() => { if (ref.current?.complete && ref.current.naturalWidth) setLoaded(true); }, []);
  return (
    <span className={cn("relative block overflow-hidden bg-surface-2", className)}>
      {!loaded && !failed && <span className="skeleton absolute inset-0 !rounded-none" />}
      {!failed && (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          ref={ref}
          src={imgSrc(src, 1400)}
          srcSet={imgSrcSet(src)}
          sizes={sizes}
          alt={alt}
          loading={priority ? "eager" : "lazy"}
          decoding="async"
          onLoad={() => setLoaded(true)}
          onError={() => setFailed(true)}
          className={cn("h-full w-full object-cover transition-[opacity,transform] duration-700 ease-sv", loaded ? "opacity-100" : "opacity-0")}
        />
      )}
      {failed && <span className="absolute inset-0 bg-gradient-to-br from-ember/30 via-surface-2 to-teal/20" />}
    </span>
  );
}
