"use client";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { autoFramePatch, touchesMeasurements, type FrameSource } from "./avatarFrame";
import type { Avatar, GarmentType, Gender, Product } from "./types";

export interface CartLine {
  key: string;
  productId: string;
  slug: string;
  name: string;
  price: number;
  size: string;
  color: string | null;
  colorHex: string | null;
  garmentType: GarmentType;
  category?: string;
  image: string | null;
  quantity: number;
}

interface CartState {
  lines: CartLine[];
  open: boolean;
  setOpen: (o: boolean) => void;
  add: (p: Product, size: string, color: string | null, qty: number) => void;
  setQty: (key: string, qty: number) => void;
  remove: (key: string) => void;
  clear: () => void;
}

export const MAX_QTY = 50;

export const useCart = create<CartState>()(
  persist(
    (set) => ({
      lines: [],
      open: false,
      setOpen: (open) => set({ open }),
      add: (p, size, color, qty) =>
        set((s) => {
          const key = `${p.slug}|${size}|${color ?? ""}`;
          const existing = s.lines.find((l) => l.key === key);
          const hex = p.colors.find((c) => c.name === color)?.hex ?? p.colors[0]?.hex ?? null;
          if (existing) {
            return { lines: s.lines.map((l) => (l.key === key ? { ...l, quantity: Math.min(MAX_QTY, l.quantity + qty) } : l)) };
          }
          return {
            lines: [
              ...s.lines,
              {
                key, productId: p.id, slug: p.slug, name: p.name, price: p.price, size, color, colorHex: hex,
                garmentType: p.garment_type, category: p.category, image: p.images[0] ?? null, quantity: Math.min(MAX_QTY, Math.max(1, qty)),
              },
            ],
          };
        }),
      setQty: (key, qty) =>
        set((s) => ({ lines: s.lines.map((l) => (l.key === key ? { ...l, quantity: Math.min(MAX_QTY, Math.max(1, Math.floor(qty) || 1)) } : l)) })),
      remove: (key) => set((s) => ({ lines: s.lines.filter((l) => l.key !== key) })),
      clear: () => set({ lines: [] }),
    }),
    { name: "trey-cart-v1", storage: createJSONStorage(() => localStorage), partialize: (s) => ({ lines: s.lines }) }
  )
);

export const cartCount = (lines: CartLine[]) => lines.reduce((a, l) => a + l.quantity, 0);
export const cartSubtotal = (lines: CartLine[]) => lines.reduce((a, l) => a + l.quantity * l.price, 0);

// ------------- avatar / body profile -------------
export const DEFAULT_AVATAR: Avatar = {
  height_cm: 168, bust_cm: 92, waist_cm: 74, hips_cm: 100, shape: "Hourglass", skin: "#8d5524", hair: "long", frame: "feminine",
};

interface AvatarState {
  avatar: Avatar;
  /** the shopper has customised the avatar (enables size recommendations) */
  saved: boolean;
  /** the shopper has entered their own body measurements */
  measured: boolean;
  /** "auto" follows each piece's gender; "user" keeps the frame the shopper picked */
  frameSource: FrameSource;
  set: (a: Partial<Avatar>) => void;
  /** switch the frame to suit a piece, unless the shopper chose one themselves */
  autoFrame: (gender: Gender | null | undefined) => void;
  /** go back to automatic frames, immediately matching the given piece */
  followPieces: (gender?: Gender | null) => void;
  reset: () => void;
}

export const useAvatar = create<AvatarState>()(
  persist(
    (set, get) => ({
      avatar: DEFAULT_AVATAR,
      saved: false,
      measured: false,
      frameSource: "auto",
      set: (a) =>
        set((s) => ({
          avatar: { ...s.avatar, ...a },
          saved: true,
          measured: s.measured || touchesMeasurements(a),
          frameSource: "frame" in a ? "user" : s.frameSource,
        })),
      autoFrame: (gender) => {
        const patch = autoFramePatch(get(), gender);
        if (patch) set((s) => ({ avatar: { ...s.avatar, ...patch } }));
      },
      followPieces: (gender) => {
        set({ frameSource: "auto" });
        get().autoFrame(gender);
      },
      reset: () => set({ avatar: DEFAULT_AVATAR, saved: false, measured: false, frameSource: "auto" }),
    }),
    {
      name: "trey-avatar-v1",
      storage: createJSONStorage(() => localStorage),
      version: 2,
      // v1 had no frame tracking: anyone who already picked masculine keeps it.
      migrate: (old, version) => {
        const s = (old ?? {}) as Partial<AvatarState>;
        if (version < 2) {
          const a = s.avatar ?? DEFAULT_AVATAR;
          const measured = !!s.saved && (["height_cm", "bust_cm", "waist_cm", "hips_cm"] as const).some((k) => a[k] !== DEFAULT_AVATAR[k]);
          return { ...s, avatar: a, measured, frameSource: s.saved && a.frame === "masculine" ? "user" : "auto" } as AvatarState;
        }
        return s as AvatarState;
      },
      partialize: (s) => ({ avatar: s.avatar, saved: s.saved, measured: s.measured, frameSource: s.frameSource }),
    }
  )
);

// ------------- admin session (tab-scoped) -------------
interface AdminState {
  token: string | null;
  admin: { id: string; email: string; name: string; avatar?: string | null } | null;
  setSession: (token: string, admin: AdminState["admin"]) => void;
  setAdmin: (admin: AdminState["admin"]) => void;
  logout: () => void;
}

export const useAdmin = create<AdminState>()(
  persist(
    (set) => ({
      token: null,
      admin: null,
      setSession: (token, admin) => set({ token, admin }),
      setAdmin: (admin) => set({ admin }),
      logout: () => set({ token: null, admin: null }),
    }),
    { name: "trey-admin-session", storage: createJSONStorage(() => sessionStorage) }
  )
);

// ------------- wishlist (saved items) -------------
export interface SavedItem { slug: string; name: string; price: number; image: string | null; colorHex: string | null; garmentType: GarmentType; at: number }

interface WishState {
  items: SavedItem[];
  toggle: (p: Product) => boolean; // returns true when added
  has: (slug: string) => boolean;
  remove: (slug: string) => void;
}

export const useWishlist = create<WishState>()(
  persist(
    (set, get) => ({
      items: [],
      has: (slug) => get().items.some((i) => i.slug === slug),
      remove: (slug) => set((s) => ({ items: s.items.filter((i) => i.slug !== slug) })),
      toggle: (p) => {
        const exists = get().items.some((i) => i.slug === p.slug);
        set((s) => ({
          items: exists
            ? s.items.filter((i) => i.slug !== p.slug)
            : [{ slug: p.slug, name: p.name, price: p.price, image: p.images[0] ?? null, colorHex: p.colors[0]?.hex ?? null, garmentType: p.garment_type, at: Date.now() }, ...s.items].slice(0, 100),
        }));
        return !exists;
      },
    }),
    { name: "trey-wishlist-v1", storage: createJSONStorage(() => localStorage) }
  )
);

// ------------- recently viewed -------------
interface RecentState { slugs: string[]; push: (slug: string) => void }
export const useRecent = create<RecentState>()(
  persist(
    (set) => ({
      slugs: [],
      push: (slug) => set((s) => ({ slugs: [slug, ...s.slugs.filter((x) => x !== slug)].slice(0, 12) })),
    }),
    { name: "trey-recent-v1", storage: createJSONStorage(() => localStorage) }
  )
);

/** Apply live server data to the bag: new prices, sold-out sizes, removed products.
 *  Returns human-readable notes describing what changed. */
export function syncCart(live: Product[]): string[] {
  const notes: string[] = [];
  const bySlug = new Map(live.map((p) => [p.slug, p]));
  useCart.setState((s) => ({
    lines: s.lines.flatMap((l) => {
      const p = bySlug.get(l.slug);
      if (!p) { notes.push(`${l.name} is no longer available and was removed`); return []; }
      if (p.in_stock[l.size] === false) { notes.push(`${l.name} (${l.size}) just sold out and was removed`); return []; }
      if (p.price !== l.price) notes.push(`${l.name} is now ${p.price < l.price ? "cheaper" : "updated"}: GH₵${p.price.toFixed(2)}`);
      return [{ ...l, productId: p.id, price: p.price, image: p.images[0] ?? l.image }];
    }),
  }));
  return notes;
}
