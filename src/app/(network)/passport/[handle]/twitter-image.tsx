import { passportOgImage } from "@/lib/og/og-images";

export const alt = "Passport on IDENTITI";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default async function Image({ params }: { params: Promise<{ handle: string }> }) {
  const { handle } = await params;
  return passportOgImage(handle);
}
