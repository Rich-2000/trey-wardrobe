"use client";
import { BellRing, KeyRound, Landmark, Lock, LogOut, Mail, MessageSquare, Palette, Pencil, Save, Send, Smartphone, Store, TriangleAlert, UserRound, Wallet, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { useAdminApi, viewAction } from "@/components/admin/adminApi";
import { ApiError } from "@/lib/api";
import { dateTime } from "@/lib/format";
import { useAdmin } from "@/lib/store";
import { ThemeSwitch } from "@/components/ui/theme";
import { AdminAvatar } from "@/components/admin/UserCard";
import { PAY_THEME } from "@/lib/payments";
import { cn } from "@/lib/format";
import type { BankAccount, MomoAccount, MomoNetwork, StoreSettings } from "@/lib/types";

const NETWORKS: MomoNetwork[] = ["MTN", "Telecel", "AirtelTigo"];
const EMPTY_BANK: BankAccount = { enabled: false, bank_name: "", account_name: "", account_number: "", branch: "" };
const EMPTY_BASICS = { store_name: "", announcement: "", delivery_fee: "", free_delivery_threshold: "", pickup_address: "", whatsapp: "", instagram: "" };
type Basics = typeof EMPTY_BASICS;
const toBasics = (st: StoreSettings): Basics => ({
  store_name: st.store_name || "", announcement: st.announcement || "",
  delivery_fee: st.delivery_fee == null ? "" : String(st.delivery_fee),
  free_delivery_threshold: st.free_delivery_threshold == null ? "" : String(st.free_delivery_threshold),
  pickup_address: st.pickup_address || "", whatsapp: st.whatsapp || "", instagram: st.instagram || "",
});
// a blank amount means "leave it as it is", not zero
const amount = (v: string) => (v.trim() === "" ? undefined : Number(v.replace(/[,\s]/g, "")));

function Switch({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button type="button" role="switch" aria-checked={on} aria-label={label} onClick={() => onChange(!on)}
      className={cn("relative h-6 w-11 shrink-0 rounded-full transition-colors duration-300", on ? "bg-emerald-500" : "bg-ink/15")}>
      <span className={cn("absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all duration-300 ease-sv", on ? "left-[22px]" : "left-0.5")} />
    </button>
  );
}

/** Greyed out and read-only while locked; every input, switch and button inside is disabled. */
function Locked({ locked, children, className }: { locked: boolean; children: React.ReactNode; className?: string }) {
  return (
    <fieldset disabled={locked} aria-disabled={locked} className={cn("min-w-0 transition duration-300", locked && "select-none opacity-55 grayscale", className)}>
      {children}
    </fieldset>
  );
}

interface AlertStatus {
  email: { enabled: boolean; via: string | null; server: string | null; sender: string | null; to: string[] };
  sms: { enabled: boolean; to: string[] };
  warnings: string[];
}
type TestResult = { ok: boolean; to?: string[]; error?: string };

function OrderAlerts() {
  const call = useAdminApi();
  const [st, setSt] = useState<AlertStatus | null>(null);
  const [busy, setBusy] = useState<"email" | "sms" | null>(null);
  const [res, setRes] = useState<Partial<Record<"email" | "sms", TestResult>>>({});

  useEffect(() => {
    call<AlertStatus>("/api/admin/alerts").then(setSt).catch(() => {});
  }, [call]);

  const test = async (channel: "email" | "sms") => {
    setBusy(channel);
    try {
      const r = await call<TestResult>(`/api/admin/alerts/test/${channel}`, { method: "POST", timeout: 60000 } as RequestInit);
      setRes((x) => ({ ...x, [channel]: r }));
      if (r.ok) toast.success(channel === "email" ? "Test email sent" : "Test SMS sent");
      else toast.error(channel === "email" ? "Test email failed" : "Test SMS failed");
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : "Could not run the test");
    } finally {
      setBusy(null);
    }
  };

  const Row = ({ channel, icon: Icon, label, on, detail, to }: { channel: "email" | "sms"; icon: typeof Mail; label: string; on: boolean; detail: string; to: string[] }) => {
    const r = res[channel];
    return (
      <div className="rounded-2xl border border-line p-3.5">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="flex items-center gap-2 text-sm font-semibold">
              <Icon className="h-4 w-4" /> {label}
              <span className={cn("rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide", on ? "bg-emerald-500/12 text-emerald-600 dark:text-emerald-400" : "bg-ink/[.06] text-fg-muted")}>{on ? "On" : "Off"}</span>
            </p>
            <p className="mt-1 truncate text-xs text-fg-muted">{on ? detail : "Not set up on the server"}</p>
            {on && to.length > 0 && <p className="mt-0.5 truncate text-xs text-fg-muted">To: <span className="font-medium text-fg">{to.join(", ")}</span></p>}
          </div>
          <button type="button" disabled={!on || busy !== null} onClick={() => test(channel)} className="btn-ghost h-10 shrink-0 px-3 text-[13px] disabled:opacity-50">
            <Send className="h-4 w-4" /> {busy === channel ? "Sending…" : "Send test"}
          </button>
        </div>
        {r && (
          <p className={cn("mt-3 rounded-xl px-3 py-2 text-xs leading-relaxed", r.ok ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300" : "bg-rose-500/10 text-rose-700 dark:text-rose-300")}>
            {r.ok ? `Sent to ${r.to?.join(", ")}. If it is not in the inbox within a minute, check Spam and Promotions.` : r.error}
          </p>
        )}
      </div>
    );
  };

  return (
    <section className="admin-card space-y-3">
      <div>
        <p className="flex items-center gap-2 font-semibold"><BellRing className="h-4 w-4 text-ember" /> New-order alerts</p>
        <p className="mt-1 text-xs text-fg-muted">Sent the moment an order is placed. Send a test to check delivery.</p>
      </div>
      {!st ? (
        <div className="skeleton h-28" />
      ) : (
        <>
          <Row channel="email" icon={Mail} label="Email" on={st.email.enabled} detail={[st.email.via, st.email.server, st.email.sender && `from ${st.email.sender}`].filter(Boolean).join(" · ")} to={st.email.to} />
          <Row channel="sms" icon={MessageSquare} label="SMS" on={st.sms.enabled} detail="Arkesel" to={st.sms.to} />
          {st.warnings.map((w) => (
            <p key={w} className="flex gap-2 rounded-xl bg-amber-500/10 px-3 py-2 text-xs leading-relaxed text-amber-800 dark:text-amber-200">
              <TriangleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" /> {w}
            </p>
          ))}
        </>
      )}
    </section>
  );
}

interface Audit { id: string; action: string; email: string; target?: string; created_at: string; ip?: string }

export default function SettingsPage() {
  const call = useAdminApi();
  const router = useRouter();
  const logout = useAdmin((s) => s.logout);
  const admin = useAdmin((s) => s.admin);
  const [s, setS] = useState<StoreSettings | null>(null);
  const [saving, setSaving] = useState(false);
  // all settings stay locked (greyed out) until the admin clicks Edit; saving or cancelling locks them again
  const [editing, setEditing] = useState(false);
  const [basics, setBasics] = useState(EMPTY_BASICS);
  const [pw, setPw] = useState({ current_password: "", new_password: "", confirm: "" });
  const [audit, setAudit] = useState<Audit[]>([]);

  // one editable row per network, whether or not Trey has an account there yet
  const [momo, setMomo] = useState<MomoAccount[]>([]);
  const [bank, setBank] = useState<BankAccount>(EMPTY_BANK);
  const resetPay = (st: StoreSettings) => {
    setMomo(NETWORKS.map((n) => st.momo_accounts?.find((a) => a.network === n) ?? { network: n, number: "", name: st.store_name || "", enabled: false }));
    setBank({ ...EMPTY_BANK, ...(st.bank ?? {}) });
  };
  const load = (st: StoreSettings) => {
    setS(st);
    setBasics(toBasics(st));
    resetPay(st);
  };
  const cancelEdit = () => {
    if (s) { setBasics(toBasics(s)); resetPay(s); }
    setEditing(false);
  };
  const setRow = (n: MomoNetwork, patch: Partial<MomoAccount>) => setMomo((rows) => rows.map((r) => (r.network === n ? { ...r, ...patch } : r)));

  useEffect(() => {
    call<StoreSettings>("/api/admin/settings").then(load).catch(() => {});
    call<{ items: Audit[] }>("/api/admin/audit?limit=30").then((r) => setAudit(r.items)).catch(() => {});
  }, [call]);

  // One save for everything. Only the store name is required and a blank amount keeps its saved
  // value, so the announcement can be changed without filling anything else in.
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!s || !editing) return;
    const store_name = basics.store_name.trim();
    if (!store_name) return toast.error("Add the store name");
    const delivery_fee = amount(basics.delivery_fee);
    const free_delivery_threshold = amount(basics.free_delivery_threshold);
    if ([delivery_fee, free_delivery_threshold].some((n) => n !== undefined && (!Number.isFinite(n) || n < 0)))
      return toast.error("Amounts must be numbers, e.g. 30 or 1000");
    const missing = momo.find((r) => r.enabled && !r.number.trim());
    if (missing) return toast.error(`Add the ${PAY_THEME[missing.network].label} number, or switch it off`);
    if (!momo.some((r) => r.enabled) && !bank.enabled) return toast.error("Turn on at least one way for customers to pay");
    setSaving(true);
    try {
      const body = {
        store_name, announcement: basics.announcement.trim(),
        delivery_fee, free_delivery_threshold, // left out (kept as saved) when blank
        pickup_address: basics.pickup_address.trim(), whatsapp: basics.whatsapp.trim(), instagram: basics.instagram.trim(),
        momo_accounts: momo.filter((r) => r.number.trim()).map((r) => ({ ...r, number: r.number.trim(), name: r.name.trim() || store_name })),
        bank,
      };
      load(await call<StoreSettings>("/api/admin/settings", { method: "PUT", body: JSON.stringify(body) }));
      setEditing(false);
      toast.success("Settings saved; live on the store", { action: viewAction("/") });
    } catch (e2) {
      toast.error(e2 instanceof ApiError ? e2.message : "Save failed");
    } finally {
      setSaving(false);
    }
  };

  const changePw = async (e: React.FormEvent) => {
    e.preventDefault();
    if (pw.new_password !== pw.confirm) return toast.error("New passwords don't match");
    try {
      await call("/api/auth/change-password", { method: "POST", body: JSON.stringify({ current_password: pw.current_password, new_password: pw.new_password }) });
      toast.success("Password changed. Please sign in again.");
      logout();
      router.replace("/admin/login");
    } catch (e2) {
      toast.error(e2 instanceof ApiError ? e2.message : "Could not change password");
    }
  };

  const signOut = () => {
    logout();
    router.replace("/admin/login");
  };
  const logoutAll = async () => {
    try {
      await call("/api/auth/logout-all", { method: "POST" });
    } catch {}
    logout();
    router.replace("/admin/login");
  };

  if (!s) return <div className="skeleton h-96" />;
  const field = (k: keyof Basics) => ({ value: basics[k], onChange: (e: React.ChangeEvent<HTMLInputElement>) => setBasics({ ...basics, [k]: e.target.value }) });

  return (
    <div className="space-y-6">
      <form onSubmit={save} className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="flex items-center gap-3 font-display text-3xl font-bold tracking-tight md:text-4xl">
          Settings
          {!editing && <span className="inline-flex items-center gap-1 rounded-full bg-ink/[.06] px-2.5 py-1 font-sans text-[11px] font-semibold uppercase tracking-wide text-fg-muted"><Lock className="h-3 w-3" /> Locked</span>}
        </h1>
        {!editing && (
          <button type="button" onClick={() => setEditing(true)} className="btn-ember"><Pencil className="h-4 w-4" /> Edit settings</button>
        )}
      </div>
      <Locked locked={!editing} className="space-y-4">
      <section className="admin-card space-y-4">
        <p className="flex items-center gap-2 font-semibold"><Store className="h-4 w-4 text-ember" /> Store</p>
        <label className="block"><span className="label">Store name</span><input value={basics.store_name} onChange={(e) => setBasics({ ...basics, store_name: e.target.value })} required maxLength={60} className="field" /></label>
        <label className="block">
          <span className="label">Announcement bar</span>
          <textarea value={basics.announcement} onChange={(e) => setBasics({ ...basics, announcement: e.target.value })} maxLength={160} rows={2} className="field resize-none" placeholder="e.g. ❄️ 'Tis the season to shine! Discover your perfect Christmas outfit 🎁💫" />
          <span className="mt-1 flex justify-between text-[11px] text-fg-muted">
            <span>Any message, offer or emoji. Leave empty to hide it.</span>
            <span>{basics.announcement.length}/160</span>
          </span>
        </label>
        <div className="grid grid-cols-2 gap-3">
          <label className="block"><span className="label">Delivery fee (GH₵)</span><input {...field("delivery_fee")} inputMode="decimal" className="field" /></label>
          <label className="block"><span className="label">Free delivery from</span><input {...field("free_delivery_threshold")} inputMode="decimal" className="field" /></label>
        </div>
        <label className="block"><span className="label">Pick-up address</span><input {...field("pickup_address")} maxLength={200} className="field" /></label>
        <div className="grid grid-cols-2 gap-3">
          <label className="block"><span className="label">WhatsApp</span><input {...field("whatsapp")} inputMode="tel" maxLength={16} className="field" /></label>
          <label className="block"><span className="label">Instagram</span><input {...field("instagram")} maxLength={60} className="field" /></label>
        </div>
        <p className="text-[11px] text-fg-muted">Only the store name is required, so you can change just the announcement. A blank amount keeps its saved value.</p>
      </section>

      <section className="admin-card space-y-4">
          <div>
            <p className="flex items-center gap-2 font-semibold"><Wallet className="h-4 w-4 text-ember" /> Ways to pay</p>
            <p className="mt-1 text-xs text-fg-muted">Customers choose at checkout and see these details after ordering. Customers on any network can pay any of your mobile money numbers.</p>
          </div>
          <div className="grid gap-4 lg:grid-cols-2">
            <div className="space-y-2.5 rounded-2xl border border-line p-3.5">
              <p className="flex items-center gap-2 text-sm font-semibold"><Smartphone className="h-4 w-4" /> Mobile money</p>
              {momo.map((r) => {
                const t = PAY_THEME[r.network];
                return (
                  <div key={r.network} className={cn("rounded-2xl p-3 transition", r.enabled ? "bg-surface-2" : "bg-transparent opacity-80")}>
                    <div className="flex items-center justify-between gap-3">
                      <span className="flex items-center gap-2 text-sm font-semibold">
                        <span className="grid h-7 min-w-7 place-items-center rounded-full px-1 text-[9px] font-black" style={{ background: t.bg, color: t.ink }}>{t.short}</span>
                        {t.label}
                      </span>
                      <Switch on={r.enabled} onChange={(v) => setRow(r.network, { enabled: v })} label={`Accept ${t.label}`} />
                    </div>
                    {r.enabled && (
                      <div className="mt-2.5 grid gap-2 sm:grid-cols-2">
                        <label className="block"><span className="label">Number</span><input value={r.number} onChange={(e) => setRow(r.network, { number: e.target.value })} inputMode="tel" maxLength={16} className="field font-mono" placeholder="024 000 0000" /></label>
                        <label className="block"><span className="label">Account name</span><input value={r.name} onChange={(e) => setRow(r.network, { name: e.target.value })} maxLength={60} className="field" /></label>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
            <div className="space-y-2.5 rounded-2xl border border-line p-3.5">
              <div className="flex items-center justify-between gap-3">
                <p className="flex items-center gap-2 text-sm font-semibold"><Landmark className="h-4 w-4" /> Bank transfer</p>
                <Switch on={bank.enabled} onChange={(v) => setBank({ ...bank, enabled: v })} label="Accept bank transfer" />
              </div>
              <div className={cn("grid gap-2 sm:grid-cols-2 transition", !bank.enabled && "opacity-60")}>
                <label className="block"><span className="label">Bank</span><input value={bank.bank_name} onChange={(e) => setBank({ ...bank, bank_name: e.target.value })} maxLength={60} className="field" placeholder="e.g. GCB Bank" /></label>
                <label className="block"><span className="label">Branch (optional)</span><input value={bank.branch} onChange={(e) => setBank({ ...bank, branch: e.target.value })} maxLength={60} className="field" /></label>
                <label className="block"><span className="label">Account name</span><input value={bank.account_name} onChange={(e) => setBank({ ...bank, account_name: e.target.value })} maxLength={80} className="field" /></label>
                <label className="block"><span className="label">Account number</span><input value={bank.account_number} onChange={(e) => setBank({ ...bank, account_number: e.target.value })} inputMode="numeric" maxLength={30} className="field font-mono" /></label>
              </div>
              <p className="text-[11px] text-fg-muted">Shown to customers who choose bank transfer, with their order reference to put in the narration.</p>
            </div>
          </div>
      </section>
      </Locked>
      {editing && (
        <div className="flex gap-2">
          <button disabled={saving} className="btn-ember"><Save className="h-4 w-4" /> {saving ? "Saving…" : "Save settings"}</button>
          <button type="button" disabled={saving} onClick={cancelEdit} className="btn-ghost disabled:opacity-50"><X className="h-4 w-4" /> Cancel</button>
        </div>
      )}
      </form>

      <OrderAlerts />

      <div className="grid gap-4 lg:grid-cols-2">
        <section className="admin-card space-y-3">
          <div>
            <p className="flex items-center gap-2 font-semibold"><Palette className="h-4 w-4 text-ember" /> Appearance</p>
            <p className="mt-1 text-xs text-fg-muted">System follows your device setting.</p>
          </div>
          <ThemeSwitch />
        </section>
        <section className="admin-card space-y-3">
          <p className="flex items-center gap-2 font-semibold"><UserRound className="h-4 w-4 text-ember" /> Account</p>
          <div className="flex items-center gap-3 rounded-2xl bg-surface-2 p-3">
            <AdminAvatar admin={admin} size={40} />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold">{admin?.name || "Trey"}</p>
              <p className="truncate text-xs text-fg-muted">{admin?.email}</p>
            </div>
            <button type="button" onClick={signOut} className="inline-flex h-10 shrink-0 items-center gap-2 rounded-xl px-3 text-[13px] font-semibold text-rose-600 transition hover:bg-rose-50 active:scale-[.97] dark:text-rose-400 dark:hover:bg-rose-500/10">
              <LogOut className="h-4 w-4" /> Sign out
            </button>
          </div>
        </section>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <form onSubmit={changePw} className="admin-card space-y-3">
          <p className="flex items-center gap-2 font-semibold"><KeyRound className="h-4 w-4 text-ember" /> Change password</p>
          <input type="password" required autoComplete="current-password" placeholder="Current password" maxLength={128} value={pw.current_password} onChange={(e) => setPw({ ...pw, current_password: e.target.value })} className="field" />
          <input type="password" required autoComplete="new-password" placeholder="New password (10+ chars, upper, lower, number)" minLength={10} maxLength={128} value={pw.new_password} onChange={(e) => setPw({ ...pw, new_password: e.target.value })} className="field" />
          <input type="password" required autoComplete="new-password" placeholder="Repeat new password" maxLength={128} value={pw.confirm} onChange={(e) => setPw({ ...pw, confirm: e.target.value })} className="field" />
          <div className="flex flex-wrap gap-2">
            <button className="btn-primary">Update password</button>
            <button type="button" onClick={logoutAll} className="btn-ghost"><LogOut className="h-4 w-4" /> Sign out all devices</button>
          </div>
        </form>
        <div className="admin-card">
          <p className="font-semibold">Security activity</p>
          <ul className="mt-3 max-h-72 space-y-2 overflow-y-auto text-sm">
            {audit.map((a) => (
              <li key={a.id} className="flex items-center justify-between gap-3 rounded-xl px-2 py-1.5 hover:bg-ink/[.02]">
                <span className={a.action === "login_failed" ? "font-semibold text-rose-600" : ""}>{a.action.replace(/_/g, " ")}{a.target ? ` · ${a.target}` : ""}</span>
                <span className="shrink-0 text-xs text-ink-500">{dateTime(a.created_at)}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}