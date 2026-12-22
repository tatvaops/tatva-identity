"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Check, Link2, Share2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";

const noopSubscribe = () => () => {};

function canNativeShare() {
  return typeof navigator !== "undefined" && typeof navigator.share === "function";
}

/**
 * Feature: projects-share-link (gated by the caller).
 * Copy the project's public link, or hand it to the device share sheet
 * where one exists. Shown to everyone, signed in or not.
 */
export function ProjectShareActions({ name, path }: Readonly<{ name: string; path: string }>) {
  const nativeShare = useSyncExternalStore(noopSubscribe, canNativeShare, () => false);
  const [copied, setCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );

  const url = () => new URL(path, window.location.origin).toString();

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url());
      setCopied(true);
      toast.success("Project link copied");
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => setCopied(false), 2200);
    } catch {
      toast.error("Could not copy the link. Copy it from the address bar instead.");
    }
  };

  const share = async () => {
    try {
      await navigator.share({ title: name, text: `${name} on IDENTITI`, url: url() });
    } catch (error) {
      // Closing the share sheet is not an error worth reporting.
      if (error instanceof DOMException && error.name === "AbortError") return;
      void copy();
    }
  };

  return (
    <>
      <Button type="button" variant="outline" onClick={copy} aria-live="polite" className="h-11 sm:h-9">
        {copied ? <Check className="text-success" aria-hidden /> : <Link2 aria-hidden />}
        {copied ? "Link copied" : "Copy link"}
      </Button>
      {nativeShare ? (
        <Button type="button" variant="outline" onClick={share} className="h-11 sm:h-9">
          <Share2 aria-hidden />
          Share
        </Button>
      ) : null}
    </>
  );
}
