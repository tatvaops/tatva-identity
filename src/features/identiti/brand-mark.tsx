import { SafeMediaImg } from "@/components/identity/media-photo";
import { hueFromId, initialsFromName } from "@/lib/domain/passport-strength";
import { publicMediaUrl } from "@/lib/media/public-url";
import { cn } from "@/lib/utils";

/** Quiet solid marks — brand blue, ink, and three neutrals. No gradients. */
const MARK_TONES = ["bg-brand", "bg-ink", "bg-[#1e3a5f]", "bg-[#134e4a]", "bg-[#3f3a36]"] as const;

const MARK_SIZES = {
  sm: "size-10 rounded-md text-[0.8125rem]",
  md: "size-11 rounded-md text-[0.875rem] sm:size-12 sm:text-[0.9375rem]",
} as const;

/**
 * Organisation mark for directory rows: logo when present, otherwise a serif
 * monogram on a deterministic tone. Decorative — the brand name sits beside it.
 */
export function BrandMark({
  id,
  name,
  src,
  size = "md",
  className,
}: Readonly<{
  id: string;
  name: string;
  src?: string | null;
  size?: keyof typeof MARK_SIZES;
  className?: string;
}>) {
  const image = publicMediaUrl(src);
  return (
    <span
      aria-hidden
      className={cn(
        "relative inline-grid shrink-0 place-items-center overflow-hidden font-display font-semibold tracking-wide text-white ring-1 ring-black/5",
        MARK_SIZES[size],
        MARK_TONES[hueFromId(id) % MARK_TONES.length],
        className,
      )}
    >
      {initialsFromName(name)}
      {image ? <SafeMediaImg src={image} alt="" className="absolute inset-0 size-full object-cover" /> : null}
    </span>
  );
}
