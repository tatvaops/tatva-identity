"use client";

import { useEffect, useRef, useState } from "react";
import { Tabs } from "@/components/ui/tabs";

/**
 * The organisation page's tab set. Inactive tab panels are not in the document, so a
 * same-page link to a section inside one (`#anchorId`, e.g. the hero's "Verification
 * ledger" link) would go nowhere after the visitor switches tab. This opens `anchorTab`
 * first, then scrolls to the section.
 */
export function CompanyTabs({
  defaultValue,
  anchorId,
  anchorTab,
  children,
}: {
  defaultValue: string;
  anchorId: string;
  anchorTab: string;
  children: React.ReactNode;
}) {
  const [value, setValue] = useState(defaultValue);
  const pendingScroll = useRef(false);

  useEffect(() => {
    function reveal() {
      pendingScroll.current = true;
      setValue(anchorTab);
    }
    function onClick(event: MouseEvent) {
      // next/link has already handled (and default-prevented) the click by the time it gets here.
      if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const link = event.target instanceof Element ? event.target.closest("a[href]") : null;
      if (link?.getAttribute("href") !== `#${anchorId}`) return;
      // Already rendered: the browser's own hash navigation handles it.
      if (document.getElementById(anchorId)) return;
      reveal();
    }
    function onHashChange() {
      if (window.location.hash === `#${anchorId}` && !document.getElementById(anchorId)) reveal();
    }
    document.addEventListener("click", onClick);
    window.addEventListener("hashchange", onHashChange);
    return () => {
      document.removeEventListener("click", onClick);
      window.removeEventListener("hashchange", onHashChange);
    };
  }, [anchorId, anchorTab]);

  useEffect(() => {
    if (!pendingScroll.current || value !== anchorTab) return;
    pendingScroll.current = false;
    // After the router has settled its own handling of the hash, which would cancel the scroll.
    const timer = window.setTimeout(() => {
      const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      document.getElementById(anchorId)?.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth", block: "start" });
    }, 80);
    return () => window.clearTimeout(timer);
  }, [value, anchorId, anchorTab]);

  return (
    <Tabs value={value} onValueChange={setValue}>
      {children}
    </Tabs>
  );
}
