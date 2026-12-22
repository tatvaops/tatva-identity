import { ImageResponse } from "next/og";
import { AppIconArt } from "@/features/pwa/app-icon-art";
import { APP_ICONS, findAppIcon } from "@/features/pwa/app-icons";

/**
 * App icons (/icons/icon-192.png, /icons/maskable-512.png, ...) drawn from the
 * brand mark at build time. Only the files listed in APP_ICONS exist.
 */
export const dynamicParams = false;

export function generateStaticParams() {
  return APP_ICONS.map((icon) => ({ file: icon.file }));
}

export async function GET(_request: Request, context: { params: Promise<{ file: string }> }) {
  const { file } = await context.params;
  const icon = findAppIcon(file);
  if (!icon) return new Response("Not found", { status: 404, headers: { "Content-Type": "text/plain; charset=utf-8" } });
  return new ImageResponse(<AppIconArt icon={icon} />, {
    width: icon.size,
    height: icon.size,
    // Fixed addresses, not hashed: a day in caches, so a redrawn mark reaches phones.
    headers: { "Cache-Control": "public, max-age=86400, stale-while-revalidate=604800" },
  });
}
