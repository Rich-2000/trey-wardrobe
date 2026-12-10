"use client";
import { useRouter } from "next/navigation";
import { useCallback } from "react";
import { api, ApiError } from "@/lib/api";
import { useAdmin } from "@/lib/store";

export const ADMIN_EVENT = "trey:admin";

/** Authenticated fetch for the dashboard; expired sessions bounce to the login screen. */
export function useAdminApi() {
  const token = useAdmin((s) => s.token);
  const logout = useAdmin((s) => s.logout);
  const router = useRouter();
  return useCallback(
    async <T,>(path: string, init: RequestInit = {}): Promise<T> => {
      try {
        return await api<T>(path, { ...init, token });
      } catch (e) {
        if (e instanceof ApiError && e.status === 401) {
          logout();
          router.replace("/admin/login");
        }
        throw e;
      }
    },
    [token, logout, router]
  );
}

let ctx: AudioContext | null = null;
export function chime() {
  try {
    ctx = ctx ?? new (window.AudioContext || (window as any).webkitAudioContext)();
    const now = ctx.currentTime;
    [880, 1320].forEach((f, i) => {
      const o = ctx!.createOscillator();
      const g = ctx!.createGain();
      o.frequency.value = f;
      o.type = "sine";
      g.gain.setValueAtTime(0.0001, now + i * 0.14);
      g.gain.exponentialRampToValueAtTime(0.18, now + i * 0.14 + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.14 + 0.35);
      o.connect(g).connect(ctx!.destination);
      o.start(now + i * 0.14);
      o.stop(now + i * 0.14 + 0.4);
    });
  } catch {}
}

/** Opens a page of the live shop in one reusable tab, so Trey can check a change straight away.
 *  Re-clicking reuses (and refreshes) the same "Trey Wardrobe" tab instead of piling up new ones. */
export function viewOnSite(path = "/") {
  const w = window.open(path, "trey-store");
  if (w) { try { w.location.href = path; w.focus(); } catch {} }
}

/** Toast action shown after saving something the customer can see. */
export const viewAction = (path = "/") => ({ label: "View on site", onClick: () => viewOnSite(path) });
