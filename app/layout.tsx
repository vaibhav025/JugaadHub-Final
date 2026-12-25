import type { Metadata } from "next";
import { Inter, Source_Code_Pro } from "next/font/google";
import "./globals.css";
import ClientProviders from "@/components/ClientProviders";
import AppBackground from "@/components/ui/AppBackground";
import { LEGAL } from "@/lib/legal";

// Typefaces: Inter for UI and headings (headings get tighter tracking via `font-display`), mono for codes/OTPs
const fontSans = Inter({
  variable: "--font-sans",
  subsets: ["latin"],
});

const fontMono = Source_Code_Pro({
  variable: "--font-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  metadataBase: new URL(LEGAL.website),
  title: "JugaadHub — Campus P2P Rentals · USICT",
  description:
    "Rent cameras, lab gear, electronics and more from verified USICT students. Refundable deposits held until return.",
  openGraph: { siteName: LEGAL.productName, type: "website", locale: "en_IN" },
};

// Applies the saved/system theme before first paint so there's no light→dark flash
const themeScript = `(function(){try{var t=localStorage.getItem("jh-theme");if(t==="dark"||(!t&&window.matchMedia("(prefers-color-scheme: dark)").matches)){document.documentElement.classList.add("dark")}}catch(e){}})();`;

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`${fontSans.variable} ${fontMono.variable} h-full antialiased`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body className="min-h-full flex flex-col bg-background text-foreground">
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[200] focus:rounded-lg focus:bg-primary focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-primary-foreground"
        >
          Skip to main content
        </a>
        <AppBackground />
        <ClientProviders>{children}</ClientProviders>
      </body>
    </html>
  );
}
