"use client";
import { AnimatePresence, motion } from "framer-motion";
import { Check, Copy, Link2, MessageCircle, Send, Share2, X } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { money } from "@/lib/format";
import { shareImagePath } from "@/lib/site";
import type { Product } from "@/lib/types";
import { DialogLayer, dialogMotion } from "@/components/ui/dialog";
import { ProductVisual } from "./ProductVisual";

const FB = () => <svg viewBox="0 0 24 24" className="h-5 w-5" fill="currentColor" aria-hidden><path d="M13.5 22v-8h2.7l.4-3.2h-3.1V8.8c0-.9.3-1.5 1.6-1.5h1.7V4.4c-.3 0-1.3-.1-2.5-.1-2.5 0-4.1 1.5-4.1 4.2v2.3H7.4V14h2.8v8h3.3z" /></svg>;
const XLogo = () => <svg viewBox="0 0 24 24" className="h-[18px] w-[18px]" fill="currentColor" aria-hidden><path d="M17.7 3h3.1l-6.8 7.8L22 21h-6.3l-4.9-6.4L5.2 21H2.1l7.3-8.3L1.8 3h6.4l4.4 5.9L17.7 3zm-1.1 16.2h1.7L7.5 4.7H5.7l10.9 14.5z" /></svg>;

/** Share a product: WhatsApp, Facebook, X, Telegram, copy link or the phone's own share menu.
 *  Every option sends the link alone, so chats show one clean card (big photo on top, then the
 *  product name and price, then the site name) with no repeated text above it. */
export function ShareSheet({ p, open, onClose }: { p: Product; open: boolean; onClose: () => void }) {
  const [url, setUrl] = useState("");
  const [copied, setCopied] = useState(false);
  useEffect(() => { setUrl(`${window.location.origin}/product/${p.slug}`); }, [p.slug]);
  useEffect(() => {
    if (!open) return;
    const k = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", k);
    return () => document.removeEventListener("keydown", k);
  }, [open, onClose]);

  // Ask the server for the preview image as soon as the menu opens: by the time the link is pasted
  // into WhatsApp the image is already made and cached, so the photo appears straight away.
  useEffect(() => {
    if (!open || !url) return;
    fetch(shareImagePath(p.slug, p.images[0])).catch(() => {});
  }, [open, url, p.slug, p.images]);

  const enc = encodeURIComponent;
  const targets = [
    { label: "WhatsApp", href: `https://wa.me/?text=${enc(url)}`, bg: "bg-[#25d366]", icon: <MessageCircle className="h-5 w-5" /> },
    { label: "Facebook", href: `https://www.facebook.com/sharer/sharer.php?u=${enc(url)}`, bg: "bg-[#1877f2]", icon: <FB /> },
    { label: "X", href: `https://twitter.com/intent/tweet?url=${enc(url)}`, bg: "bg-black", icon: <XLogo /> },
    { label: "Telegram", href: `https://t.me/share/url?url=${enc(url)}`, bg: "bg-[#229ed9]", icon: <Send className="h-5 w-5" /> },
  ];

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      toast.success("Link copied", { description: "Paste it anywhere: it shows the photo and price." });
      setTimeout(() => setCopied(false), 1800);
    } catch {
      toast.error("Copy failed; please copy the link manually");
    }
  };
  const native = async () => {
    // link only: with a title or text, some apps paste extra words above the preview card
    try { await navigator.share({ url }); onClose(); } catch {}
  };

  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.div className="fixed inset-0 z-[90] bg-black/45 backdrop-blur-sm" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose} />
          <DialogLayer className="z-[91]">
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-label="Share this product"
              {...dialogMotion}
              className="w-full max-w-md overflow-y-auto overscroll-contain rounded-[1.75rem] border border-line bg-surface p-4 shadow-pop sm:p-5"
            >
              <div className="flex items-center justify-between">
                <p className="font-display text-lg font-bold">Share</p>
                <button onClick={onClose} className="icon-btn" aria-label="Close"><X className="h-4 w-4" /></button>
              </div>
              {/* preview of what the link will look like */}
              <div className="mt-3 flex gap-3 overflow-hidden rounded-2xl border border-line bg-canvas p-2.5">
                <div className="h-20 w-16 shrink-0 overflow-hidden rounded-xl"><ProductVisual image={p.images[0]} type={p.garment_type} color={p.colors[0]?.hex ?? "#ddd"} alt="" sizes="64px" /></div>
                <div className="min-w-0 py-0.5">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-fg-subtle">Trey Wardrobe</p>
                  <p className="line-clamp-1 text-sm font-semibold">{p.name}</p>
                  <p className="text-sm font-bold text-ember">{money(p.price)}</p>
                  <p className="truncate text-[11px] text-fg-muted">{url.replace(/^https?:\/\//, "")}</p>
                </div>
              </div>
              <div className="mt-4 grid grid-cols-4 gap-2">
                {targets.map((t, i) => (
                  <motion.a key={t.label} href={t.href} target="_blank" rel="noopener noreferrer" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.04 * i }} className="group flex flex-col items-center gap-1.5 text-[11px] font-medium text-fg-muted">
                    <span className={`grid h-12 w-12 place-items-center rounded-2xl text-white shadow-card transition group-hover:-translate-y-0.5 group-active:scale-95 ${t.bg}`}>{t.icon}</span>
                    {t.label}
                  </motion.a>
                ))}
              </div>
              <div className="mt-4 flex items-center gap-2 rounded-2xl border border-line bg-canvas p-1.5 pl-3">
                <Link2 className="h-4 w-4 shrink-0 text-fg-subtle" />
                <input readOnly value={url} onFocus={(e) => e.currentTarget.select()} className="min-w-0 flex-1 bg-transparent text-sm text-fg outline-none" aria-label="Product link" />
                <button onClick={copy} className={`btn h-9 rounded-xl px-3 text-xs ${copied ? "bg-emerald-500 text-white" : "bg-inverse text-inverse-fg"}`}>
                  {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />} {copied ? "Copied" : "Copy"}
                </button>
              </div>
              {typeof navigator !== "undefined" && "share" in navigator && (
                <button onClick={native} className="btn-ghost mt-2 h-11 w-full"><Share2 className="h-4 w-4" /> More options (Instagram, Snapchat, SMS…)</button>
              )}
            </motion.div>
          </DialogLayer>
        </>
      )}
    </AnimatePresence>
  );
}
