import type { Metadata, Viewport } from "next";
import { Source_Sans_3, Source_Serif_4 } from "next/font/google";
import { cookies } from "next/headers";
import { AppProviders } from "@/components/providers/app-providers";
import { product } from "@/lib/config";
import { LOCALE_COOKIE, parseLocale } from "@/lib/i18n";
import { SITE_SHORT_NAME, TITLE_TEMPLATE, metadataBase } from "@/lib/seo/site";
import "./globals.css";

const sans = Source_Sans_3({
  subsets: ["latin"],
  variable: "--font-source-sans",
  weight: ["400", "500", "600", "700"],
});

const display = Source_Serif_4({
  subsets: ["latin"],
  variable: "--font-source-serif",
  weight: ["400", "600"],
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
  themeColor: "#111a42",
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
