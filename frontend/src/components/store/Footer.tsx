import Link from "next/link";
import { Logo } from "@/components/ui/Logo";

export function Footer() {
  return (
    <footer className="mt-24 bg-deep text-white">
      <div className="container py-14 lg:py-16">
        <div className="grid grid-cols-2 gap-10 md:grid-cols-[1.6fr_1fr_1fr_1fr_1fr]">
          <div className="col-span-2 md:col-span-1">
            <Logo inverted />
            <p className="mt-4 max-w-xs text-sm text-white/60">
              Modern menswear, womenswear, unisex pieces and wigs: designed for comfort, cut for confidence, made for everyday Accra.
            </p>
          </div>
          {[
            ["Shop", [["/shop?sale=true", "Sale"], ["/shop?gender=women", "Women"], ["/shop?gender=men", "Men"], ["/shop?gender=unisex", "Unisex"], ["/shop?sort=newest", "New arrivals"]]],
            ["Hair", [["/shop?category=wigs", "All wigs"], ["/shop?category=wigs&q=bob", "Bob wigs"], ["/shop?category=wigs&q=braided", "Braided wigs"], ["/shop?category=installations", "Book an installation"]]],
            ["Help", [["/track", "Track your order"], ["/fit-finder", "Fit finder"], ["/about#delivery", "Delivery & returns"], ["/about#sizes", "Size guide"]]],
            ["Trey Wardrobe", [["/about", "Our story"]]],
          ].map(([title, links]) => (
            <div key={title as string}>
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-white/40">{title as string}</p>
              <ul className="mt-4 space-y-2.5">
                {(links as string[][]).map(([href, label]) => (
                  <li key={href}>
                    <Link href={href} className="text-sm text-white/75 transition hover:text-ember">
                      {label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </div>
      <div className="overflow-hidden border-t border-white/5 py-4">
        <div className="flex w-max animate-marquee gap-10 whitespace-nowrap font-display text-6xl font-bold text-white/[.06] md:text-8xl">
          {Array.from({ length: 8 }).map((_, i) => (
            <span key={i}>TREY WARDROBE ·</span>
          ))}
        </div>
      </div>
    </footer>
  );
}
