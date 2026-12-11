import type { Metadata, Viewport } from "next";
import { MotionProvider } from "@/components/ui/MotionProvider";
import { AppToaster } from "@/components/ui/AppToaster";
import { ThemeColourSync, ThemeProvider, themeScript } from "@/components/ui/theme";
import { SITE_NAME, SITE_URL } from "@/lib/site";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  applicationName: SITE_NAME,
  title: { default: "Trey Wardrobe: Fashion, wigs & installations in Ghana", template: "%s · Trey Wardrobe" },
  description: "Shop menswear, womenswear, unisex pieces and quality wigs in Ghana, with wig installation in Accra. Pay easily by mobile money or bank transfer.",
  icons: { icon: "/icon.svg" },
  openGraph: { title: "Trey Wardrobe", description: "Redefine your everyday style. Fashion and wigs delivered across Ghana, with installation in Accra.", type: "website", siteName: SITE_NAME, locale: "en_GH", url: SITE_URL },
  twitter: { card: "summary_large_image", title: "Trey Wardrobe", description: "Redefine your everyday style." },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        {/* one status-bar colour tag; the script below and ThemeColourSync keep it equal to the header */}
        <meta name="theme-color" content="#f6f4ef" />
        {/* applies the saved theme before first paint, so there is no flash */}
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body>
        <ThemeProvider>
          <MotionProvider>
            <ThemeColourSync />
            {children}
            <AppToaster />
          </MotionProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
