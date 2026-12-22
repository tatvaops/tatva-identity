"use client";

import { useEffect, useRef, useState, type ComponentType } from "react";
import { Loader2, Share2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useFeature } from "@/components/providers/feature-flags-provider";

type SheetProps = { handle: string; occupationMode?: string; name?: string; owner?: boolean; className?: string };

let sheetModule: Promise<typeof import("@/features/profile/profile-share")> | null = null;

/** The profile share sheet, fetched once and only when someone means to share. */
function loadSheet() {
  sheetModule ??= import("@/features/profile/profile-share").catch((error: unknown) => {
    sheetModule = null;
    throw error;
  });
  return sheetModule;
}

/**
 * "Share" in the Today quick actions: the existing profile share sheet (QR, copy link, device
 * share), whose code and animation library load on the first tap instead of with the feed. The
 * sheet then opens by itself and stays in place for later taps.
 */
export function TodayShareButton({
  handle,
  occupationMode,
  name,
  className,
}: Readonly<{ handle: string; occupationMode: string; name: string; className?: string }>) {
  const [Sheet, setSheet] = useState<ComponentType<SheetProps> | null>(null);
  const [pending, setPending] = useState(false);
  const openWhenLoaded = useRef(false);
  const holder = useRef<HTMLSpanElement>(null);
  // With the QR sheet switched off the profile control shares at once, which a browser only
  // allows straight from a tap: it is then left for the member's next tap instead of clicked here.
  const sheetOn = useFeature("profile-share-qr");

  useEffect(() => {
    if (!Sheet || !openWhenLoaded.current) return;
    openWhenLoaded.current = false;
    holder.current?.querySelector("button")?.click();
  }, [Sheet]);

  if (Sheet) {
    return (
      <span ref={holder} className="contents">
        <Sheet handle={handle} occupationMode={occupationMode} name={name} owner className={className} />
      </span>
    );
  }

  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      className={className}
      aria-busy={pending || undefined}
      onPointerEnter={() => void loadSheet().catch(() => undefined)}
      onFocus={() => void loadSheet().catch(() => undefined)}
      onClick={() => {
        if (pending) return;
        setPending(true);
        openWhenLoaded.current = sheetOn;
        loadSheet()
          .then((loaded) => setSheet(() => loaded.ProfileShareButton))
          .catch(() => {
            openWhenLoaded.current = false;
            setPending(false);
            toast.error("Sharing could not open", { description: "Check your connection and try again." });
          });
      }}
    >
      {pending ? <Loader2 className="motion-safe:animate-spin" aria-hidden /> : <Share2 aria-hidden />}
      <span>Share</span>
    </Button>
  );
}
