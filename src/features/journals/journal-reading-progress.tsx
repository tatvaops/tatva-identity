"use client";

import { useEffect, useRef } from "react";
import { useFeature } from "@/components/providers/feature-flags-provider";
import { PROJECT_FLAGS } from "@/lib/features/registry/projects";

/**
 * Feature: projects-journal-reading-progress.
 * A thin brand bar pinned to the top of the viewport that fills as the
 * reader moves through the journal element with `targetId`. Purely visual
 * (screen readers have their own position), so it is hidden from them.
 */
export function JournalReadingProgress({ targetId }: Readonly<{ targetId: string }>) {
  const enabled = useFeature(PROJECT_FLAGS.journalReadingProgress);
  const bar = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!enabled) return;
    const target = document.getElementById(targetId);
    const element = bar.current;
    if (!target || !element) return;
    let frame = 0;
    const update = () => {
      frame = 0;
      const rect = target.getBoundingClientRect();
      const scrollable = rect.height - window.innerHeight;
      const read = scrollable <= 0 ? (rect.top <= 0 ? 1 : 0) : -rect.top / scrollable;
      const progress = Math.min(1, Math.max(0, read));
      element.style.transform = `scaleX(${progress})`;
      element.parentElement?.setAttribute("data-visible", progress > 0.005 ? "true" : "false");
    };
    const schedule = () => {
      if (!frame) frame = window.requestAnimationFrame(update);
    };
    update();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(schedule);
    observer?.observe(target);
    return () => {
      if (frame) window.cancelAnimationFrame(frame);
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
      observer?.disconnect();
    };
  }, [enabled, targetId]);

  if (!enabled) return null;
  return (
    <div
      aria-hidden
      data-visible="false"
      className="pointer-events-none fixed inset-x-0 top-0 z-[60] h-[3px] bg-transparent opacity-0 transition-opacity duration-300 data-[visible=true]:opacity-100 print:hidden"
    >
      <div ref={bar} className="h-full origin-left bg-brand will-change-transform" style={{ transform: "scaleX(0)" }} />
    </div>
  );
}
