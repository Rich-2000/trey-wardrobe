import "server-only";
import { readFile } from "node:fs/promises";
import path from "node:path";

/** Onest (the site font) for share cards, loaded from disk so previews never depend on a font download. */
export async function ogFonts() {
  const dir = path.join(process.cwd(), "node_modules", "@fontsource", "onest", "files");
  const load = (w: number) => readFile(path.join(dir, `onest-latin-${w}-normal.woff`)).catch(() => null);
  const [r, b, x] = await Promise.all([load(400), load(700), load(800)]);
  return [
    r && { name: "Onest", data: r, weight: 400 as const, style: "normal" as const },
    b && { name: "Onest", data: b, weight: 700 as const, style: "normal" as const },
    x && { name: "Onest", data: x, weight: 800 as const, style: "normal" as const },
  ].filter(Boolean) as { name: string; data: Buffer; weight: 400 | 700 | 800; style: "normal" }[];
}
