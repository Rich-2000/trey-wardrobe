import { readFile } from "node:fs/promises";
import path from "node:path";
import { ImageResponse } from "next/og";
import { ogFonts } from "@/lib/og-fonts";
import { fetchProductServer, shareImage } from "@/lib/server-catalogue";

export const alt = "Trey Wardrobe product";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
export const revalidate = 300;

async function photoData(src?: string | null): Promise<string | null> {
  const s = shareImage(src);
  if (!s) return null;
  try {
    if (s.file) {
      const buf = await readFile(path.join(process.cwd(), "public", s.file));
      return `data:image/jpeg;base64,${buf.toString("base64")}`;
    }
    if (s.url) {
      const ctrl = new AbortController();
      const t = setTimeout(() => ctrl.abort(), 4000);
      const r = await fetch(s.url, { signal: ctrl.signal });
      clearTimeout(t);
      if (!r.ok) return null;
      const type = r.headers.get("content-type") || "image/jpeg";
      if (!/jpe?g|png/.test(type)) return null;
      return `data:${type};base64,${Buffer.from(await r.arrayBuffer()).toString("base64")}`;
    }
  } catch {}
  return null;
}

/** 1200×630 share card: product photo + name + price, in Trey Wardrobe branding. */
export default async function Image({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const p = await fetchProductServer(slug);
  const photo = await photoData(p?.images[0]);
  const off = p?.compare_at_price ? Math.round((1 - p.price / p.compare_at_price) * 100) : 0;
  // "GHS" rather than the cedi sign: the built-in preview font has no ₵ glyph
  const price = (n: number) => `GHS ${n.toLocaleString("en-GH", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", background: "#f6f4ef", fontFamily: "Onest" }}>
        <div style={{ width: 470, height: 630, display: "flex", background: "#111111", position: "relative" }}>
          {photo ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={photo} alt="" width={470} height={630} style={{ width: 470, height: 630, objectFit: "cover" }} />
          ) : (
            <div style={{ display: "flex", width: "100%", height: "100%", alignItems: "center", justifyContent: "center", color: "#ff5a1f", fontSize: 120, fontWeight: 800 }}>T.</div>
          )}
          {off > 0 && (
            <div style={{ position: "absolute", top: 28, left: 28, display: "flex", background: "#ff5a1f", color: "white", fontSize: 30, fontWeight: 800, padding: "8px 18px", borderRadius: 999 }}>{`-${off}%`}</div>
          )}
        </div>
        <div style={{ flex: 1, display: "flex", flexDirection: "column", justifyContent: "space-between", padding: "56px 60px" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
            <div style={{ width: 64, height: 64, borderRadius: 18, background: "#111111", display: "flex", alignItems: "center", justifyContent: "center", color: "white", fontSize: 34, fontWeight: 800 }}>T</div>
            <div style={{ display: "flex", flexDirection: "column" }}>
              <div style={{ display: "flex", fontSize: 34, fontWeight: 800, color: "#111111", letterSpacing: -1 }}>TREY<span style={{ color: "#ff5a1f" }}>.</span></div>
              <div style={{ fontSize: 15, letterSpacing: 8, color: "#625f5a" }}>WARDROBE</div>
            </div>
          </div>
          <div style={{ display: "flex", flexDirection: "column" }}>
            <div style={{ fontSize: 22, textTransform: "uppercase", letterSpacing: 3, color: "#625f5a" }}>{p ? `${p.gender} / ${p.fit} fit` : "Trey Wardrobe"}</div>
            <div style={{ fontSize: 62, fontWeight: 800, color: "#111111", lineHeight: 1.05, marginTop: 14, letterSpacing: -2 }}>{p?.name ?? "Modern everyday style"}</div>
            {p && (
              <div style={{ display: "flex", alignItems: "baseline", gap: 18, marginTop: 26 }}>
                <div style={{ fontSize: 54, fontWeight: 800, color: off ? "#ff5a1f" : "#111111" }}>{price(p.price)}</div>
                {p.compare_at_price && <div style={{ fontSize: 32, color: "#8c8881", textDecoration: "line-through" }}>{price(p.compare_at_price)}</div>}
              </div>
            )}
            {p && <div style={{ fontSize: 24, color: "#625f5a", marginTop: 14 }}>{`Sizes ${p.sizes.join(" / ")}`}</div>}
          </div>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
            <div style={{ display: "flex", flexShrink: 0, whiteSpace: "nowrap", background: "#ff5a1f", color: "white", fontSize: 28, fontWeight: 700, padding: "16px 34px", borderRadius: 999 }}>Shop now</div>
            <div style={{ display: "flex", fontSize: 21, color: "#625f5a", marginLeft: 20, textAlign: "right" }}>Pay by mobile money or bank. Delivered across Ghana.</div>
          </div>
        </div>
      </div>
    ),
    { ...size, fonts: await ogFonts() }
  );
}
