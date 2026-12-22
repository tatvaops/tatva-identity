import { gigOgImage } from "@/lib/og/og-images";

export const alt = "Gig on IDENTITI";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default async function Image({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return gigOgImage(id);
}
