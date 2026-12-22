"use client";

import { useEffect, useRef } from "react";

/**
 * For a row of links that scrolls sideways on phones: brings the current one into view when the page opens.
 * Place it inside the element that holds the row, and mark the current link with `aria-current`.
 */
export function KeepCurrentInView({ current }: Readonly<{ current: string }>) {
  const marker = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const frame = marker.current?.parentElement;
    const item = frame?.querySelector<HTMLElement>("[aria-current]:not([aria-current='false'])");
    if (!frame || !item) return;
    let row = item.parentElement;
    while (row && row !== frame && row.scrollWidth <= row.clientWidth) row = row.parentElement;
    if (!row || row.scrollWidth <= row.clientWidth) return;
    const from = item.getBoundingClientRect().left - row.getBoundingClientRect().left;
    row.scrollLeft += from - (row.clientWidth - item.offsetWidth) / 2;
  }, [current]);
  return <span ref={marker} hidden />;
}
