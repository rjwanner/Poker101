import type { Metadata, Viewport } from "next";
import { Footer } from "@/components/Footer";
import { IosShellInit } from "@/components/IosShellInit";
import { MobileTabBar } from "@/components/MobileTabBar";
import { Navbar } from "@/components/Navbar";
import { PreferencesProvider } from "@/components/PreferencesProvider";
import "./globals.css";

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#0e1217",
};

const SITE_URL = (
  process.env.NEXT_PUBLIC_SITE_URL || "https://holdemlab.app"
).replace(/\/+$/, "");

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: "HoldemLab — Texas Hold'em EV & GTO Trainer",
    template: "%s · HoldemLab",
  },
  description:
    "Free No-Limit Texas Hold'em simulator, equity & range calculator, EV/GTO math tools, preflop charts, and progressive learning hub.",
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "HoldemLab",
  },
  icons: {
    icon: "/icon.svg",
    apple: "/icons/apple-touch-icon.png",
  },
  openGraph: {
    type: "website",
    siteName: "HoldemLab",
    title: "HoldemLab — Texas Hold'em EV & GTO Trainer",
    description:
      "Play 2–9 handed NL Hold'em against 6 calibrated bot archetypes, run exact/Monte Carlo equity calculations, inspect 100bb GTO charts, and master EV math.",
    url: SITE_URL,
    images: [
      {
        url: "/og-image.png",
        width: 1200,
        height: 630,
        alt: "HoldemLab — Free Texas Hold'em EV & GTO Trainer",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "HoldemLab — Texas Hold'em EV & GTO Trainer",
    description:
      "Free client-side Texas Hold'em simulator, equity calculator, GTO charts, and progressive learning hub.",
    images: ["/og-image.png"],
  },
};

const appJsonLd = {
  "@context": "https://schema.org",
  "@type": "SoftwareApplication",
  name: "HoldemLab",
  applicationCategory: "EducationalApplication",
  operatingSystem: "Web",
  offers: {
    "@type": "Offer",
    price: "0",
    priceCurrency: "USD",
  },
  description:
    "Free No-Limit Texas Hold'em simulator, equity and range calculator, EV/GTO math lab, preflop charts, and interactive learning hub.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className="dark">
      <body className="flex min-h-dvh w-full max-w-full flex-col overflow-x-clip antialiased">
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(appJsonLd) }}
        />
        <PreferencesProvider>
          <IosShellInit />
          <Navbar />
          <div className="min-w-0 flex-1 pl-[env(safe-area-inset-left)] pr-[env(safe-area-inset-right)] pb-[calc(3.75rem+env(safe-area-inset-bottom))] md:pb-0">
            {children}
          </div>
          <Footer />
          <MobileTabBar />
        </PreferencesProvider>
      </body>
    </html>
  );
}
