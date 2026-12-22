"use client";

/**
 * The member shell (feature discovery-member-nav). One chrome mode per route, from the map in
 * shell-nav.ts:
 *   site       public directories and profiles: header, phone tab bar, footer;
 *   app        the member's own pages: header and tab bar, no marketing footer;
 *   focus      onboarding: a minimal bar, no navigation, no footer;
 *   immersive  an open chat on a phone (/messages?c=...): no header, tab bar or footer below lg.
 *
 * Only an open chat needs the query string. The parts that depend on it read it inside their
 * own Suspense boundaries, whose fallback is the path's mode, so a page that is ever rendered
 * statically still builds, and the page content never sits inside a boundary.
 *
 * The root sets --shell-bottom-bar (the height the tab bar takes at the bottom of this screen,
 * 0px when there is none) and --shell-bottom-safe (the home-indicator inset a bar must clear
 * when it sits at the very bottom), for sticky and fixed bars on pages:
 *   bottom-[var(--shell-bottom-bar,calc(3.5rem+1px+env(safe-area-inset-bottom)))]
 *   pb-[calc(0.75rem+var(--shell-bottom-safe,0px))]
 */
import { usePathname, useSearchParams } from "next/navigation";
import { Suspense, useState, type ReactNode } from "react";
import { useFeature } from "@/components/providers/feature-flags-provider";
import { useDictionary } from "@/components/providers/locale-provider";
import { SkipLink } from "@/components/layout/page-nav";
import { ShellBottomBar } from "@/components/layout/shell-bottom-bar";
import { ShellFooter } from "@/components/layout/shell-footer";
import { FocusBar, ShellHeader } from "@/components/layout/shell-header";
import {
  CHROME_TRAITS,
  IMMERSIVE_THREAD_FEATURE,
  chromeModeFor,
  chromeModeForPath,
  showsShellNotice,
  type ChromeMode,
} from "@/components/layout/shell-nav";
import { CommandPalette } from "@/features/command/command-palette";
import { cn } from "@/lib/utils";

/**
 * With the tab bar (phones): it takes 57px plus the inset and covers the inset itself. From md
 * up there is none, and none while the inbox holds a conversation open over the screen.
 */
const WITH_BAR = [
  "[--shell-bottom-bar:calc(3.5rem+1px+env(safe-area-inset-bottom))] [--shell-bottom-safe:0px]",
  "md:[--shell-bottom-bar:0px] md:[--shell-bottom-safe:env(safe-area-inset-bottom)]",
  "[html[data-immersive=chat]_&]:[--shell-bottom-bar:0px] [html[data-immersive=chat]_&]:[--shell-bottom-safe:env(safe-area-inset-bottom)]",
].join(" ");
const WITHOUT_BAR = "[--shell-bottom-bar:0px] [--shell-bottom-safe:env(safe-area-inset-bottom)]";

type RenderChrome = (mode: ChromeMode) => ReactNode;

/** Renders a chrome part for the route's full mode (path and query). */
function RouteChrome({ pathMode, render }: Readonly<{ pathMode: ChromeMode; render: RenderChrome }>) {
  return (
    <Suspense fallback={render(pathMode)}>
      <RouteChromeWithQuery render={render} />
    </Suspense>
  );
}

function RouteChromeWithQuery({ render }: Readonly<{ render: RenderChrome }>) {
  const pathname = usePathname();
  const search = useSearchParams();
  const immersiveChat = useFeature(IMMERSIVE_THREAD_FEATURE);
  return <>{render(chromeModeFor(pathname, search, immersiveChat))}</>;
}

export function ChromeShell({
  children,
  bleed = false,
  notice,
  launcher,
}: Readonly<{ children: ReactNode; bleed?: boolean; notice?: ReactNode; launcher?: ReactNode }>) {
  const pathname = usePathname();
  const copy = useDictionary();
  const pathMode = chromeModeForPath(pathname);
  const traits = CHROME_TRAITS[pathMode];
  const showNotice = notice != null && showsShellNotice(pathname, pathMode);
  // <main>'s enter animation (transform and filter) makes it the box an open conversation's
  // full-screen layer is placed in, so a shell that opens on the inbox skips it. Decided once,
  // so leaving the inbox does not replay it.
  const [enterAnimation] = useState(() => !pathname.startsWith("/messages"));

  return (
    // A column at least the viewport tall, with <main> taking the spare height, so the footer
    // sits at the bottom of the viewport on short pages (empty lists, error states).
    <div data-chrome={pathMode} className={cn("flex min-h-dvh flex-col", traits.bottomBar ? WITH_BAR : WITHOUT_BAR)}>
      <SkipLink label={copy.skip} />
      {traits.header === "focus" ? (
        <FocusBar />
      ) : (
        <RouteChrome pathMode={pathMode} render={(mode) => <ShellHeader mode={mode} launcher={launcher} />} />
      )}
      {traits.palette ? <CommandPalette /> : null}
      <main
        id="main-content"
        tabIndex={-1}
        className={cn(
          "min-w-0 flex-[1_0_auto] focus:outline-none",
          enterAnimation && "motion-safe:animate-in motion-safe:fade-in motion-safe:duration-200",
          bleed ? "w-full" : "page-wrap px-4 py-5 sm:py-6 md:px-6 md:py-8 lg:px-8",
        )}
      >
        {showNotice ? notice : null}
        {children}
      </main>
      {!bleed && traits.footer ? <ShellFooter /> : null}
      {traits.bottomBar ? <RouteChrome pathMode={pathMode} render={(mode) => <ShellBottomBar mode={mode} />} /> : null}
    </div>
  );
}
