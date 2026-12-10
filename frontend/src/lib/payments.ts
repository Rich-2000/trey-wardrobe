import type { MomoNetwork, PayMethod } from "./types";

/** Brand look for each way to pay (used by the checkout choice and the payment sheet). */
export const PAY_THEME: Record<MomoNetwork | "bank", { label: string; short: string; bg: string; ink: string; sheet: string }> = {
  MTN: { label: "MTN MoMo", short: "MTN", bg: "#ffcc00", ink: "#004f71", sheet: "from-[#ffe14d] via-[#fff6c7] to-[#f6f4ef]" },
  Telecel: { label: "Telecel Cash", short: "Telecel", bg: "#e60000", ink: "#ffffff", sheet: "from-[#ffd6d6] via-[#fff1f1] to-[#f6f4ef]" },
  AirtelTigo: { label: "AT Money", short: "AT", bg: "#1d3fa8", ink: "#ffffff", sheet: "from-[#d7e0ff] via-[#eef2ff] to-[#f6f4ef]" },
  bank: { label: "Bank transfer", short: "Bank", bg: "#111827", ink: "#ffffff", sheet: "from-[#e5e7eb] via-[#f3f4f6] to-[#f6f4ef]" },
};

export const METHOD_LABEL: Record<PayMethod, string> = { momo: "Mobile money", bank: "Bank transfer" };

/** Ghana mobile prefixes, so checkout can pre-select the customer's network from their number. */
const PREFIX: Record<string, MomoNetwork> = {
  "024": "MTN", "025": "MTN", "053": "MTN", "054": "MTN", "055": "MTN", "059": "MTN",
  "020": "Telecel", "050": "Telecel",
  "026": "AirtelTigo", "027": "AirtelTigo", "056": "AirtelTigo", "057": "AirtelTigo",
};

export function networkFromPhone(phone: string): MomoNetwork | null {
  let d = (phone || "").replace(/\D/g, "");
  if (d.startsWith("233")) d = "0" + d.slice(3);
  if (d.length >= 3 && !d.startsWith("0")) d = "0" + d;
  return PREFIX[d.slice(0, 3)] ?? null;
}
