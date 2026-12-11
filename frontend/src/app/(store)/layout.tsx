import { CartDrawer } from "@/components/store/CartDrawer";
import { BackToTop } from "@/components/store/BackToTop";
import { CommandPalette } from "@/components/store/CommandPalette";
import { QuickView } from "@/components/store/QuickView";
import { Footer } from "@/components/store/Footer";
import { Navbar } from "@/components/store/Navbar";
import { StoreBridge } from "@/components/store/StoreBridge";

export default function StoreLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <StoreBridge />
      <Navbar />
      {/* phones: the header is flush with the top, so give every page the same 12px breathing room it had before */}
      <main className="min-h-[60vh] pt-3 md:pt-0">{children}</main>
      <div className="bg-deep lg:bg-transparent">
        <Footer />
      </div>
      <CartDrawer />
      <CommandPalette />
      <QuickView />
      <BackToTop />
    </>
  );
}
