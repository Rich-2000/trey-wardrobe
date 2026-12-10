import { readFile } from "node:fs/promises";
import path from "node:path";
import { ImageResponse } from "next/og";
import { ogFonts } from "@/lib/og-fonts";

export const alt = "Trey Wardrobe: modern menswear, womenswear and unisex fashion";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

const PICKS = ["one-shoulder-ruched-slit-maxi", "off-shoulder-ruffle-midi-dress", "denim-jacquard-shirt-shorts-set"];

/** Default share card for the homepage and pages without their own image. */
export default async function Image() {
  const photos = await Promise.all(
    PICKS.map(async (s) => {
      try {
        const b = await readFile(path.join(process.cwd(), "public", "products", "jpg", `${s}.jpg`));
        return `data:image/jpeg;base64,${b.toString("base64")}`;
      } catch {
        return null;
      }
    })
  );
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", background: "#111111", color: "white", fontFamily: "Onest" }}>
        <div style={{ width: 560, display: "flex", flexDirection: "column", justifyContent: "space-between", padding: 60 }}>
          <div style={{ display: "flex", flexDirection: "column" }}>
            <div style={{ display: "flex", fontSize: 44, fontWeight: 800, letterSpacing: -1 }}>TREY<span style={{ color: "#ff5a1f" }}>.</span></div>
            <div style={{ fontSize: 16, letterSpacing: 9, color: "#a5a29c" }}>WARDROBE</div>
          </div>
          <div style={{ fontSize: 64, fontWeight: 800, lineHeight: 1.02, letterSpacing: -2 }}>Redefine your everyday style</div>
          <div style={{ fontSize: 24, color: "#a5a29c" }}>Women / Men / Unisex. Pay by mobile money or bank.</div>
        </div>
        <div style={{ flex: 1, display: "flex", gap: 14, padding: "40px 40px 40px 0" }}>
          {photos.map((ph, i) =>
            ph ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img key={i} src={ph} alt="" width={190} height={550} style={{ width: 190, height: 550, objectFit: "cover", borderRadius: 28, marginTop: i === 1 ? 0 : 30 }} />
            ) : (
              <div key={i} style={{ width: 190, height: 550, borderRadius: 28, background: "#ff5a1f" }} />
            )
          )}
        </div>
      </div>
    ),
    { ...size, fonts: await ogFonts() }
  );
}
