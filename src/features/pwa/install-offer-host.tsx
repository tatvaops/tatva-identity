"use client";

import { useEffect, useId, useState, useSyncExternalStore } from "react";
import { usePathname } from "next/navigation";
import { SquarePlus, Share, X } from "lucide-react";
import { toast } from "sonner";
import { BrandMark } from "@/components/brand/identiti-mark";
import { Button } from "@/components/ui/button";
import { CARD_SAVED_EVENT } from "@/features/pwa/constants";
import {
  INSTALL_MEMORY_KEY,
  installOfferAllowedOn,
  installOfferVariant,
  isIosDevice,
  localDay,
  markDismissed,
  markInstalled,
  markOffered,
  parseInstallMemory,
  recordMemberVisit,
  type InstallMemory,
  type InstallPlatform,
  type InstallTrigger,
  type InstallVariant,
} from "@/features/pwa/install-offer";
import { promptInstall, useInstalledNow, useInstallPrompt } from "@/features/pwa/install-prompt-store";
import { isFramed, readLocal, useLocalValue, writeLocal } from "@/features/pwa/local-store";
import { OFFLINE_CARD_KEY } from "@/features/pwa/offline-card";

const noopSubscribe = () => () => undefined;

function readMemory(): InstallMemory {
  return parseInstallMemory(readLocal(INSTALL_MEMORY_KEY));
}

function saveMemory(memory: InstallMemory) {
  writeLocal(INSTALL_MEMORY_KEY, JSON.stringify(memory));
}

function useIsIos(): boolean {
  return useSyncExternalStore(
    noopSubscribe,
    () => isIosDevice({ userAgent: navigator.userAgent, platform: navigator.platform, maxTouchPoints: navigator.maxTouchPoints }),
    () => false,
  );
}

function useFramed(): boolean {
  return useSyncExternalStore(noopSubscribe, isFramed, () => false);
}

function useStandalone(): boolean {
  return useSyncExternalStore(
    noopSubscribe,
    () =>
      window.matchMedia("(display-mode: standalone)").matches ||
      (navigator as Navigator & { standalone?: boolean }).standalone === true,
    () => false,
  );
}

function installPlatform({ framed, prompt, ios }: { framed: boolean; prompt: boolean; ios: boolean }): InstallPlatform {
  if (framed) return "none";
  if (prompt) return "prompt";
  return ios ? "ios" : "none";
}

/** Offer delay after a visit is counted: the page settles first, the offer is never the first thing seen. */
const VISIT_DELAY_MS = 4000;
/** After saving the card the moment is the member's own, so the offer follows quickly. */
const CARD_SAVED_DELAY_MS = 1200;

/**
 * The install offer: on Android and desktop Chrome a small "Install IDENTITI"
 * card that opens the browser's install dialog, on iPhone the Share then
 * "Add to Home Screen" steps. When it appears is decided in install-offer.ts.
 */
export function InstallOfferHost({ member }: Readonly<{ member: boolean }>) {
  const pathname = usePathname();
  const deferred = useInstallPrompt();
  const installedNow = useInstalledNow();
  const ios = useIsIos();
  const standalone = useStandalone();
  const framed = useFramed();
  const cardSaved = Boolean(useLocalValue(OFFLINE_CARD_KEY));
  const [trigger, setTrigger] = useState<InstallTrigger | null>(null);
  const [variant, setVariant] = useState<InstallVariant | null>(null);

  // Count a member's visit (once a day). From the second day, the visit may offer install.
  useEffect(() => {
    if (!member || framed) return;
    const memory = recordMemberVisit(readMemory(), localDay(new Date()));
    saveMemory(memory);
    if (memory.visitDays < 2) return;
    const timer = window.setTimeout(() => setTrigger((current) => current ?? "visit"), VISIT_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [member, framed]);

  // Saving the passport card is the best moment: the app is what opens it with no signal.
  useEffect(() => {
    const onSaved = () => setTrigger("card-saved");
    window.addEventListener(CARD_SAVED_EVENT, onSaved);
    return () => window.removeEventListener(CARD_SAVED_EVENT, onSaved);
  }, []);

  useEffect(() => {
    if (installedNow) saveMemory(markInstalled(readMemory(), new Date()));
  }, [installedNow]);

  const platform = installPlatform({ framed, prompt: Boolean(deferred), ios });
  useEffect(() => {
    if (!trigger || variant) return;
    const decided = installOfferVariant({ memory: readMemory(), platform, standalone, trigger, member, pathname });
    if (!decided) return;
    const timer = window.setTimeout(
      () => {
        saveMemory(markOffered(readMemory()));
        setTrigger(null);
        setVariant(decided);
      },
      trigger === "card-saved" ? CARD_SAVED_DELAY_MS : 0,
    );
    return () => window.clearTimeout(timer);
  }, [trigger, variant, platform, standalone, member, pathname]);

  if (!variant || installedNow || !installOfferAllowedOn(pathname)) return null;
  // The browser's prompt is single use; without it there is nothing for the button to do.
  if (variant === "prompt" && !deferred) return null;

  function dismiss() {
    saveMemory(markDismissed(readMemory(), new Date()));
    setVariant(null);
  }

  async function install() {
    const outcome = await promptInstall();
    if (outcome === "accepted") {
      saveMemory(markInstalled(readMemory(), new Date()));
      toast.success("Installing IDENTITI", { description: "It opens from your home screen like an app." });
    } else {
      saveMemory(markDismissed(readMemory(), new Date()));
    }
    setVariant(null);
  }

  return <InstallOffer variant={variant} cardSaved={cardSaved} onInstall={install} onDismiss={dismiss} />;
}

function InstallOffer({
  variant,
  cardSaved,
  onInstall,
  onDismiss,
}: Readonly<{ variant: InstallVariant; cardSaved: boolean; onInstall: () => void; onDismiss: () => void }>) {
  const titleId = useId();
  const ios = variant === "ios";
  return (
    <aside
      aria-labelledby={titleId}
      className="fixed inset-x-3 bottom-[calc(3.5rem+1px+env(safe-area-inset-bottom)+0.75rem)] z-30 mx-auto max-w-md print:hidden md:inset-x-auto md:bottom-6 md:right-6 md:mx-0 md:w-[23.5rem]"
    >
      <div
        className="chrome-float rounded-2xl p-4 motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-bottom-2 motion-safe:duration-300"
        aria-live="polite"
      >
        <div className="flex items-start gap-3">
          <BrandMark size="lg" />
          <div className="min-w-0 flex-1 pt-0.5">
            <h2 id={titleId} className="type-card text-foreground">
              {ios ? "Add IDENTITI to your Home Screen" : "Install IDENTITI"}
            </h2>
            {ios ? null : (
              <p className="mt-1 text-[13px] leading-5 text-muted-foreground">
                Open your passport from the home screen in one tap.
                {cardSaved ? " Your saved card opens even with no signal." : null}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onDismiss}
            aria-label="Dismiss"
            className="-mr-1.5 -mt-1.5 grid size-11 shrink-0 place-items-center rounded-full text-muted-foreground transition-colors hover:bg-[color-mix(in_srgb,var(--foreground)_5%,transparent)] hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:size-9"
          >
            <X className="size-4" aria-hidden />
          </button>
        </div>
        {ios ? (
          <>
            <ol className="mt-3 space-y-2 text-sm leading-5 text-foreground">
              <li className="flex items-center gap-2.5">
                <span className="grid size-7 shrink-0 place-items-center rounded-full bg-secondary text-xs font-semibold text-brand">1</span>
                <span className="min-w-0">
                  Tap <Share className="mx-0.5 inline size-4 align-[-3px] text-brand" aria-label="Share" /> in the browser bar
                  <span className="text-muted-foreground"> (in Safari it can be under •••)</span>
                </span>
              </li>
              <li className="flex items-center gap-2.5">
                <span className="grid size-7 shrink-0 place-items-center rounded-full bg-secondary text-xs font-semibold text-brand">2</span>
                <span className="min-w-0">
                  Choose <span className="font-semibold">Add to Home Screen</span>{" "}
                  <SquarePlus className="mx-0.5 inline size-4 align-[-3px] text-brand" aria-hidden />
                </span>
              </li>
            </ol>
            <p className="mt-3 text-xs leading-5 text-muted-foreground">
              The Home Screen app keeps its own sign-in and saved card, so sign in there once and save your card again.
            </p>
            <div className="mt-3 flex justify-end">
              <Button type="button" variant="outline" className="h-11 px-5 sm:h-9" onClick={onDismiss}>
                Got it
              </Button>
            </div>
          </>
        ) : (
          <div className="mt-3 flex items-center justify-end gap-2">
            <Button type="button" variant="ghost" className="h-11 sm:h-9" onClick={onDismiss}>
              Not now
            </Button>
            <Button type="button" className="h-11 px-5 sm:h-9" onClick={onInstall}>
              Install
            </Button>
          </div>
        )}
      </div>
    </aside>
  );
}
