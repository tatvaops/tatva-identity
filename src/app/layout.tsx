import type { Metadata, Viewport } from "next";
import { Manrope, Newsreader } from "next/font/google";
import { cookies } from "next/headers";
import { AppProviders } from "@/components/providers/app-providers";
import { product } from "@/lib/config";
import { LOCALE_COOKIE, parseLocale } from "@/lib/i18n";
import { SITE_SHORT_NAME, TITLE_TEMPLATE, metadataBase } from "@/lib/seo/site";
import "./globals.css";

/* Drawn2-caliber stacks: Manrope UI + Newsreader display. */
const sans = Manrope({
  subsets: ["latin"],
  variable: "--font-manrope",
  weight: ["400", "500", "600", "700"],
});

const display = Newsreader({
  subsets: ["latin"],
  variable: "--font-newsreader",
  weight: ["400", "500", "600"],
});

export const metadata: Metadata = {
  metadataBase: metadataBase(),
  title: {
    default: product.name,
    template: TITLE_TEMPLATE,
  },
  description: product.tagline,
  applicationName: SITE_SHORT_NAME,
  openGraph: { siteName: product.name, type: "website" },
};

export const viewport: Viewport = {
  viewportFit: "cover",
  width: "device-width",
  initialScale: 1,
  themeColor: "#1f35d8",
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const locale = parseLocale((await cookies()).get(LOCALE_COOKIE)?.value);
  return (
    <html lang={locale}>
      <body className={`${sans.variable} ${display.variable} font-sans`}>
        <AppProviders locale={locale}>{children}</AppProviders>
      </body>
    </html>
  );
}
