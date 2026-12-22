"use client";

import { Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export function PassportQrDownload({
  svg,
  fileName = "passport-qr.png",
  label = "Download PNG",
  className,
  withIcon = false,
}: {
  svg: string;
  /** Optional: defaults to passport-qr.png. */
  fileName?: string;
  /** Optional visible label. */
  label?: string;
  className?: string;
  /** Optional leading download icon. */
  withIcon?: boolean;
}) {
  function download() {
    const blob = new Blob([svg], { type: "image/svg+xml;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const image = new Image();
    image.onload = () => {
      const canvas = document.createElement("canvas");
      canvas.width = 512;
      canvas.height = 512;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
      const png = canvas.toDataURL("image/png");
      const link = document.createElement("a");
      link.href = png;
      link.download = fileName;
      link.click();
      URL.revokeObjectURL(url);
    };
    image.src = url;
  }
  return (
    <Button type="button" variant="outline" size="sm" className={cn("mt-3 h-11 w-full sm:h-8", className)} onClick={download}>
      {withIcon ? <Download aria-hidden /> : null}
      {label}
    </Button>
  );
}
