import { readFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import { API_ORIGIN, fetchProductServer } from "@/lib/server-catalogue";

/**
 * Link-preview image for a product: /share-image/<slug>.jpg
 *
 * WhatsApp, Facebook, Instagram, X, Telegram, iMessage and Slack only show the big photo-on-top
 * preview when the image is a real, fast, lightweight file. So this is a 1200×630 progressive JPEG
 * (usually 60–150 KB): the product photo shown whole in the centre over a soft, blurred copy of itself.
 * No text is drawn on it; the app shows the product name and site name under the photo itself.
 */
export const runtime = "nodejs";

const W = 1200;
const H = 630;
const CACHE = "public, max-age=86400, s-maxage=604800, stale-while-revalidate=2592000";

async function fetchBytes(url: string, ms = 5000): Promise<Buffer | null> {
  try {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), ms);
    const r = await fetch(url, { signal: ctrl.signal, cache: "force-cache" });
    clearTimeout(t);
    if (!r.ok || !(r.headers.get("content-type") || "").startsWith("image/")) return null;
    return Buffer.from(await r.arrayBuffer());
  } catch {
    return null;
  }
}

/** Original product photo bytes, wherever the photo lives. */
async function photo(src: string | undefined, origin: string): Promise<Buffer | null> {
  if (!src) return null;
  if (src.startsWith("/products/")) {
    // bundled demo photos: read from disk (Docker / local), or over HTTP from our own CDN (Vercel)
    try {
      return await readFile(path.join(process.cwd(), "public", src));
    } catch {
      return fetchBytes(`${origin}${src}`);
    }
  }
  if (src.startsWith("/api/media/")) return fetchBytes(`${API_ORIGIN}${src}`);
  if (src.includes("images.unsplash.com")) {
    const u = new URL(src);
    u.searchParams.set("w", "1200");
    u.searchParams.set("fm", "jpg");
    u.searchParams.set("q", "80");
    return fetchBytes(u.toString());
  }
  if (/^https:\/\//.test(src)) return fetchBytes(src);
  return null;
}

async function compose(input: Buffer): Promise<Buffer> {
  const base = sharp(input, { failOn: "none" }).rotate(); // honour phone-camera orientation
  // background: a tiny copy of the photo, scaled up and blurred into a soft colour wash.
  // (Two pipelines on purpose: sharp applies only one resize per pipeline.)
  const tiny = await base.clone().resize(12, 7, { fit: "cover" }).modulate({ brightness: 0.8, saturation: 1.15 }).toBuffer();
  const [bg, fg] = await Promise.all([
    sharp(tiny).resize(W, H, { kernel: "cubic" }).blur(40).toBuffer(),
    base.clone().resize(W - 120, H, { fit: "inside" }).toBuffer({ resolveWithObject: true }),
  ]);
  const left = Math.round((W - fg.info.width) / 2);
  const top = Math.round((H - fg.info.height) / 2);
  return sharp(bg)
    .composite([{ input: fg.data, left, top }])
    .jpeg({ quality: 80, progressive: true, mozjpeg: true, chromaSubsampling: "4:2:0" })
    .toBuffer();
}

export async function GET(req: Request, { params }: { params: Promise<{ file: string }> }) {
  const { file } = await params;
  const slug = file.replace(/\.jpe?g$/i, "");
  const origin = new URL(req.url).origin;
  const p = await fetchProductServer(slug);
  const raw = p ? await photo(p.images[0], origin) : null;

  if (!raw) {
    // no product or no reachable photo: fall back to the site-wide card
    return Response.redirect(`${origin}/opengraph-image`, 307);
  }
  try {
    const jpg = await compose(raw);
    return new Response(new Uint8Array(jpg), {
      headers: {
        "Content-Type": "image/jpeg",
        "Content-Length": String(jpg.length),
        "Cache-Control": CACHE,
        "Content-Disposition": `inline; filename="${slug}.jpg"`,
      },
    });
  } catch {
    return Response.redirect(`${origin}/opengraph-image`, 307);
  }
}
