/** Public site address used for share links and social previews. Set NEXT_PUBLIC_SITE_URL in production. */
// Falls back to Vercel's production address, so previews never point at localhost on a deployed site.
export const SITE_URL = (
  process.env.NEXT_PUBLIC_SITE_URL ||
  (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : "http://localhost:3000")
).replace(/\/$/, "");
export const SITE_NAME = "Trey Wardrobe";
export const productUrl = (slug: string) => `${SITE_URL}/product/${slug}`;

/** Versioned link-preview image. The version changes when the main photo changes, so apps that
 *  cache previews (WhatsApp, Facebook) fetch the new photo instead of showing the old one. */
export function shareImagePath(slug: string, photo?: string | null) {
  let h = 0;
  for (const c of photo ?? "") h = (h * 31 + c.charCodeAt(0)) | 0;
  return `/share-image/${slug}.jpg?v=${(h >>> 0).toString(36)}`;
}
export const shareImageUrl = (slug: string, photo?: string | null) => `${SITE_URL}${shareImagePath(slug, photo)}`;
