"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { getProducts, getSettings, type ProductQuery } from "./api";
import { FALLBACK_SETTINGS } from "./fallback";
import type { Paged, Product, StoreSettings } from "./types";

export const CATALOGUE_EVENT = "trey:catalogue";

/** Products with offline fallback + live refresh whenever Trey edits the catalogue. */
export function useProducts(query: ProductQuery) {
  const key = JSON.stringify(query);
  const [data, setData] = useState<(Paged<Product> & { offline?: boolean }) | null>(null);
  const [loading, setLoading] = useState(true);
  const seq = useRef(0);

  const load = useCallback(async () => {
    const id = ++seq.current;
    try {
      const res = await getProducts(JSON.parse(key));
      if (id === seq.current) setData(res); // ignore out-of-order responses
    } catch {
      if (id === seq.current) setData({ items: [], total: 0, page: 1, pages: 1 });
    } finally {
      if (id === seq.current) setLoading(false);
    }
  }, [key]);

  useEffect(() => {
    setLoading(true);
    load();
    const h = () => load();
    window.addEventListener(CATALOGUE_EVENT, h);
    window.addEventListener("online", h);
    return () => {
      window.removeEventListener(CATALOGUE_EVENT, h);
      window.removeEventListener("online", h);
    };
  }, [load]);

  return { data, loading, reload: load };
}

export function useStoreSettings() {
  const [s, setS] = useState<StoreSettings>(FALLBACK_SETTINGS);
  useEffect(() => {
    let alive = true;
    // a failed refresh keeps the last settings from the server instead of falling back
    const load = () => getSettings().then((v) => alive && setS((prev) => (v === FALLBACK_SETTINGS && prev !== FALLBACK_SETTINGS ? prev : v)));
    load();
    window.addEventListener(CATALOGUE_EVENT, load);
    return () => {
      alive = false;
      window.removeEventListener(CATALOGUE_EVENT, load);
    };
  }, []);
  return s;
}

export function useDebounced<T>(value: T, ms = 300) {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return v;
}

/** The visible part of the screen (shrinks when the on-screen keyboard opens on phones).
 *  Used to keep centred modals fully on screen above the keyboard. */
export function useVisualViewport(active = true) {
  const [vv, setVv] = useState<{ height: number; top: number } | null>(null);
  useEffect(() => {
    if (!active || typeof window === "undefined") return;
    const v = window.visualViewport;
    const read = () => setVv(v ? { height: Math.round(v.height), top: Math.round(v.offsetTop) } : { height: window.innerHeight, top: 0 });
    read();
    v?.addEventListener("resize", read);
    v?.addEventListener("scroll", read);
    window.addEventListener("resize", read);
    return () => { v?.removeEventListener("resize", read); v?.removeEventListener("scroll", read); window.removeEventListener("resize", read); };
  }, [active]);
  return vv;
}

/** Locks page scrolling while an overlay is open, without the layout jump from the scrollbar disappearing. */
export function useScrollLock(locked: boolean) {
  useEffect(() => {
    if (!locked) return;
    const b = document.body;
    const prev = { overflow: b.style.overflow, pr: b.style.paddingRight };
    const gap = window.innerWidth - document.documentElement.clientWidth;
    b.style.overflow = "hidden";
    if (gap > 0) b.style.paddingRight = `${gap}px`;
    return () => { b.style.overflow = prev.overflow; b.style.paddingRight = prev.pr; };
  }, [locked]);
}