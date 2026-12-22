import type { Metadata, Viewport } from "next";
import { Manrope, Newsreader } from "next/font/google";
import { cookies } from "next/headers";
import { hasSupabaseSessionCookie } from "@/app/api/search/discover/cache-policy";
import { AppProviders } from "@/components/providers/app-providers";
import { APP_ICON_METADATA } from "@/features/pwa/app-icons";
import { PWA_FLAGS } from "@/features/pwa/constants";
import { PwaRoot } from "@/features/pwa/pwa-root";
import { product } from "@/lib/config";
import { isFeatureEnabled } from "@/lib/features/flags";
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

const siteMetadata: Metadata = {
  metadataBase: metadataBase(),
  title: {
    default: product.name,
    template: TITLE_TEMPLATE,
  },
  description: product.tagline,
  applicationName: SITE_SHORT_NAME,
  openGraph: { siteName: product.name, type: "website" },
};

/** The app icons (tab, iPhone Home Screen) come with the installable app; switched off, the head is as before. */
export async function generateMetadata(): Promise<Metadata> {
  if (!(await isFeatureEnabled(PWA_FLAGS.installableApp))) return siteMetadata;
  return { ...siteMetadata, icons: APP_ICON_METADATA, appleWebApp: { title: SITE_SHORT_NAME } };
}

export const viewport: Viewport = {
  viewportFit: "cover",
  width: "device-width",
  initialScale: 1,
  themeColor: "#1f35d8",
};

/** When this request read the operator switches; the client keeps the newest reading. */
function requestClock(): number {
  return Date.now();
}

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const cookieStore = await cookies();
  const locale = parseLocale(cookieStore.get(LOCALE_COOKIE)?.value);
  const [installable, offlineCard] = await Promise.all([
    isFeatureEnabled(PWA_FLAGS.installableApp),
    isFeatureEnabled(PWA_FLAGS.offlineCard),
  ]);
  const switchesReadAt = requestClock();
  // Only gates the install offer's "second visit" rule; pages and actions check the session themselves.
  const member = hasSupabaseSessionCookie(cookieStore.getAll().map((cookie) => cookie.name));
  return (
    <html lang={locale}>
      <body className={`${sans.variable} ${display.variable} font-sans`}>
        <AppProviders locale={locale}>
          {children}
          <PwaRoot installable={installable} offlineCard={offlineCard} switchesReadAt={switchesReadAt} member={member} />
        </AppProviders>
      </body>
    </html>
  );
}
