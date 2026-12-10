import Link from "next/link";
import { ArrowRight, Search } from "lucide-react";
import { SearchButton } from "./SearchButton";

const LINKS = [
  { href: "/shop?gender=women", label: "Women" },
  { href: "/shop?gender=men", label: "Men" },
  { href: "/shop?sort=newest", label: "New in" },
  { href: "/shop?sale=true", label: "Sale" },
];

/** Shared 404 body, used for unknown URLs and for products that no longer exist. */
export function NotFoundContent() {
  return (
    <section className="container flex min-h-[62vh] flex-col items-center justify-center py-16 text-center sm:py-24">
      <p className="font-display text-[clamp(5rem,22vw,9rem)] font-bold leading-none tracking-tighter text-ember">404</p>
      <h1 className="mt-3 text-balance font-display text-2xl font-bold sm:text-3xl">This page went out of style</h1>
      <p className="mt-2 max-w-sm text-balance text-sm text-fg-muted">The link may be old or the piece may have sold out. Try a search, or pick up from one of these.</p>
      <div className="mt-7 flex w-full max-w-xs flex-col gap-2 sm:max-w-none sm:flex-row sm:justify-center">
        <Link href="/shop" className="btn-primary">Back to the shop <ArrowRight className="h-4 w-4" /></Link>
        <SearchButton className="btn-ghost"><Search className="h-4 w-4" /> Search the store</SearchButton>
      </div>
      <div className="mt-8 flex flex-wrap justify-center gap-2">
        {LINKS.map((l) => <Link key={l.href} href={l.href} className="pill h-9">{l.label}</Link>)}
      </div>
    </section>
  );
}
