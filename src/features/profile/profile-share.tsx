"use client";

import { useEffect, useState } from "react";
import { Check, Share2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export function ProfileShareButton({
  handle,
  occupationMode,
  className,
}: {
  handle: string;
  occupationMode?: string;
  className?: string;
}) {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), 2400);
    return () => window.clearTimeout(timer);
  }, [copied]);

  return (
    <Button
      variant="outline"
      size="sm"
      className={cn("gap-1.5", className)}
      onClick={async () => {
        const path = occupationMode === "blue_collar" || occupationMode === "contractor" ? `/gig-workers/${handle}` : `/professionals/${handle}`;
        const url = `${window.location.origin}${path}`;
        if (navigator.share) {
          await navigator.share({ url, title: "Professional profile" }).catch(() => undefined);
          return;
        }
        const ok = await navigator.clipboard
          .writeText(url)
          .then(() => true)
          .catch(() => false);
        if (ok) setCopied(true);
      }}
    >
      {copied ? <Check aria-hidden /> : <Share2 aria-hidden />}
      <span aria-live="polite">{copied ? "Link copied" : "Share"}</span>
    </Button>
  );
}
