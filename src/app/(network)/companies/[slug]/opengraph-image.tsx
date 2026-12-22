import { organisationOgImage } from "@/lib/og/og-images";

export const alt = "Company profile on IDENTITI";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default async function Image({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  return organisationOgImage(slug);
}
