"use client";
import { AnimatePresence, motion } from "framer-motion";
import { Megaphone, WifiOff } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { FALLBACK_SETTINGS } from "@/lib/fallback";
import { CATALOGUE_EVENT, useStoreSettings } from "@/lib/hooks";
import { useRealtime } from "@/lib/realtime";

/** Announcement toast, offline banner and the live catalogue socket for the storefront. */
export function StoreBridge() {
  const settings = useStoreSettings();
  const [online, setOnline] = useState(true);
  useRealtime("public", (e) => {
    if (["catalogue.changed", "stock.changed", "settings.changed"].includes(e.event)) {
      window.dispatchEvent(new Event(CATALOGUE_EVENT));
    }
  });
  // only the announcement saved in admin settings, never the built-in placeholder
  const msg = settings === FALLBACK_SETTINGS ? "" : (settings.announcement || "").trim();
  // Announcement pops up as a toast shortly after load, then again every minute.
  useEffect(() => {
    if (!msg) { toast.dismiss("announcement"); return; }
    const show = () => {
      if (document.visibilityState === "hidden") return;
      // never cover an open modal, sheet or drawer (search, bag, quick view, payment…)
      if (document.querySelector('[role="dialog"][aria-modal="true"], #mobile-menu')) return;
      toast(msg, { id: "announcement", duration: 6000, icon: <Megaphone className="h-4 w-4" /> });
    };
    const first = setTimeout(show, 1200);
    const every = setInterval(show, 60_000);
    return () => { clearTimeout(first); clearInterval(every); toast.dismiss("announcement"); };
  }, [msg]);
  useEffect(() => {
    const up = () => setOnline(navigator.onLine);
    up();
    window.addEventListener("online", up);
    window.addEventListener("offline", up);
    return () => {
      window.removeEventListener("online", up);
      window.removeEventListener("offline", up);
    };
  }, []);

  return (
    <>
      <AnimatePresence>
        {!online && (
          <motion.div initial={{ height: 0 }} animate={{ height: "auto" }} exit={{ height: 0 }} className="overflow-hidden bg-amber-400 text-center text-xs font-semibold text-ink">
            <p className="flex items-center justify-center gap-2 py-2">
              <WifiOff className="h-3.5 w-3.5" /> You’re offline; browsing saved collection. Your bag is kept safe.
            </p>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}