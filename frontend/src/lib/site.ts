/** Public site address used for share links and social previews. Set NEXT_PUBLIC_SITE_URL in production. */
export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000").replace(/\/$/, "");
export const SITE_NAME = "Trey Wardrobe";
export const productUrl = (slug: string) => `${SITE_URL}/product/${slug}`;
