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
      <main className="min-h-[60vh]">{children}</main>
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
