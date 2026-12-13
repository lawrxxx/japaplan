import type { Metadata, Viewport } from "next";
import { Fraunces } from "next/font/google";
import { GeistSans } from "geist/font/sans";
import { GeistMono } from "geist/font/mono";
import "./globals.css";
import { SiteHeader } from "@/components/site/header";
import { SiteFooter } from "@/components/site/footer";

const displaySerif = Fraunces({
  subsets: ["latin"],
  weight: ["500", "600", "700"],
  variable: "--font-display-serif",
  display: "swap",
});

export const metadata: Metadata = {
  title: {
    default: "JapaPlan: Your move abroad starts with a plan",
    template: "%s · JapaPlan",
  },
  description:
    "Explore Canada, the UK, Australia, New Zealand and Germany. Get a free migration report showing where you could go, rough costs in naira and what to do next.",
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL || "https://japaplan.xyz"),
  applicationName: "JapaPlan",
  openGraph: {
    type: "website",
    siteName: "JapaPlan",
    locale: "en_NG",
    title: "JapaPlan: Your move abroad starts with a plan",
    description:
      "Compare Canada, the UK, Australia, New Zealand and Germany. Free migration report with visa routes, naira costs and next steps.",
  },
  twitter: {
    card: "summary_large_image",
    title: "JapaPlan: Your move abroad starts with a plan",
    description:
      "Compare Canada, the UK, Australia, New Zealand and Germany. Free migration report with visa routes, naira costs and next steps.",
  },
};

export const viewport: Viewport = {
  themeColor: "#faf8f4",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en-NG" className={`${displaySerif.variable} ${GeistSans.variable} ${GeistMono.variable}`}>
      <body className="flex min-h-dvh flex-col bg-background text-foreground antialiased">
        <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-white focus:px-3 focus:py-2">
          Skip to content
        </a>
        <SiteHeader />
        <main id="main" className="flex-1">
          {children}
        </main>
        <SiteFooter />
      </body>
    </html>
  );
}
