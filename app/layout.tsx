import type { Metadata, Viewport } from "next";
import { SiteHeader } from "@/components/SiteHeader";
import "./globals.css";

export const metadata: Metadata = {
  title: "Store SDS Manager",
  description: "Find, view and print Safety Data Sheets for chemicals used in the store.",
};

export const viewport: Viewport = { width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="flex min-h-full flex-col">
        <a href="#main" className="sr-only focus:not-sr-only focus:bg-[#FFD500] focus:p-3 focus:text-[#0B1B3A] focus:font-black">Skip to content</a>
        <SiteHeader />
        <main id="main" className="mx-auto w-full max-w-6xl flex-1 px-4 py-6">{children}</main>
        <footer className="border-t-4 border-[#5b78b0] px-4 py-4 text-center text-sm">Store SDS Manager · Search and add sheets, no login needed.</footer>
      </body>
    </html>
  );
}
