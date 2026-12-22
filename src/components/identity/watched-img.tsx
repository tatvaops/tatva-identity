"use client";

import { useEffect, useEffectEvent, useRef, type ComponentProps } from "react";

/**
 * An image that says when it cannot be shown. The browser can give up on a picture before React is listening, and the
 * error event is lost then, so the element is also asked once it is attached.
 */
export function WatchedImg({
  onBroken,
  alt,
  ...props
}: Readonly<Omit<ComponentProps<"img">, "ref" | "onError"> & { alt: string; onBroken: () => void }>) {
  const ref = useRef<HTMLImageElement>(null);
  const report = useEffectEvent(onBroken);
  useEffect(() => {
    const image = ref.current;
    if (!image?.complete || image.naturalWidth > 0) return;
    // A valid drawing without a size of its own also measures 0, so let the browser decide.
    image.decode().catch(() => report());
  }, []);
  // eslint-disable-next-line @next/next/no-img-element
  return <img {...props} ref={ref} alt={alt} onError={onBroken} />;
}
