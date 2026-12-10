"use client";
import { Camera, Loader2 } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { useAdminApi } from "@/components/admin/adminApi";
import { ApiError, mediaUrl } from "@/lib/api";
import { cn } from "@/lib/format";
import { useAdmin } from "@/lib/store";

type Admin = NonNullable<ReturnType<typeof useAdmin.getState>["admin"]>;
type Live = "connecting" | "live" | "offline";

const initialOf = (a: Admin | null) => (a?.name || a?.email || "T").trim().charAt(0).toUpperCase();

/** Round profile photo, or the first letter of the name on a warm gradient when there's no photo. */
export function AdminAvatar({ admin, size = 32, className, live }: { admin: Admin | null; size?: number; className?: string; live?: Live }) {
  const [broken, setBroken] = useState(false);
  const src = admin?.avatar && !broken ? mediaUrl(admin.avatar) : null;
  useEffect(() => setBroken(false), [admin?.avatar]);
  return (
    <span className={cn("relative inline-grid shrink-0 place-items-center", className)} style={{ width: size, height: size }}>
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt="" onError={() => setBroken(true)} className="h-full w-full rounded-full object-cover" />
      ) : (
        <span className="grid h-full w-full place-items-center rounded-full bg-gradient-to-br from-ember to-amber-400 font-bold text-white" style={{ fontSize: Math.round(size * 0.42) }}>
          {initialOf(admin)}
        </span>
      )}
      {live && (
        <span
          title={live === "live" ? "Live: new orders arrive instantly" : live === "connecting" ? "Reconnecting…" : "Offline: new orders won't show until it reconnects"}
          className={cn(
            "absolute bottom-0 right-0 h-[30%] max-h-3 min-h-2 w-[30%] min-w-2 max-w-3 rounded-full ring-2 ring-surface",
            live === "live" ? "bg-emerald-400" : live === "connecting" ? "bg-amber-400" : "bg-rose-400"
          )}
        />
      )}
    </span>
  );
}

/** Profile-photo upload/remove, shared by the sidebar card and the account menu. */
export function useAvatarUpload() {
  const call = useAdminApi();
  const setAdmin = useAdmin((s) => s.setAdmin);
  const [busy, setBusy] = useState(false);
  const save = useCallback(
    async (avatar: string) => {
      const me = await call<Admin>("/api/auth/me", { method: "PATCH", body: JSON.stringify({ avatar }) });
      setAdmin(me);
      return me;
    },
    [call, setAdmin]
  );
  const upload = useCallback(
    async (file: File | undefined) => {
      if (!file) return;
      if (!/^image\/(jpeg|png|webp)$/.test(file.type)) return toast.error("Choose a JPEG, PNG or WebP photo");
      if (file.size > 8 * 1024 * 1024) return toast.error("Photo must be under 8 MB");
      setBusy(true);
      try {
        const fd = new FormData();
        fd.append("file", file);
        const r = await call<{ url: string }>("/api/admin/upload?kind=avatar", { method: "POST", body: fd });
        await save(r.url);
        toast.success("Profile photo updated");
      } catch (e) {
        toast.error(e instanceof ApiError ? e.message : "Couldn't upload the photo");
      } finally {
        setBusy(false);
      }
    },
    [call, save]
  );
  const remove = useCallback(async () => {
    setBusy(true);
    try {
      await save("");
      toast.success("Photo removed; showing your initial");
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : "Couldn't remove the photo");
    } finally {
      setBusy(false);
    }
  }, [save]);
  return { busy, upload, remove };
}

/** Sidebar footer: who is signed in, with a live-connection dot on the photo.
 *  Tapping the photo opens the device's photo picker directly; no menu in between. */
export function UserCard({ live, compact = false }: { live: Live; compact?: boolean }) {
  const admin = useAdmin((s) => s.admin);
  const { busy, upload } = useAvatarUpload();
  const file = useRef<HTMLInputElement>(null);

  return (
    <div className={cn("flex items-center gap-3 rounded-2xl bg-[rgb(var(--side-fg)/.07)] text-[rgb(var(--side-fg))]", compact ? "justify-center p-1.5" : "p-2.5")}>
      <button
        type="button"
        disabled={busy}
        onClick={() => file.current?.click()}
        aria-label={admin?.avatar ? "Change profile photo" : "Add a profile photo"}
        title={admin?.avatar ? "Change photo" : "Add a photo"}
        className="group relative rounded-full outline-none ring-offset-2 focus-visible:ring-2 focus-visible:ring-ember"
      >
        <AdminAvatar admin={admin} size={compact ? 40 : 42} live={live} />
        <span className={cn("absolute inset-0 grid place-items-center rounded-full bg-black/45 text-white transition", busy ? "opacity-100" : "opacity-0 group-hover:opacity-100")}>
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Camera className="h-4 w-4" />}
        </span>
      </button>
      {!compact && (
        <div className="min-w-0 flex-1">
          <p className="truncate text-[13px] font-semibold leading-tight">{admin?.name || "Trey"}</p>
          <p className="truncate text-[11px] text-[rgb(var(--side-fg)/.6)]">{admin?.email}</p>
        </div>
      )}
      <input ref={file} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={(e) => { upload(e.target.files?.[0]); e.target.value = ""; }} />
    </div>
  );
}
