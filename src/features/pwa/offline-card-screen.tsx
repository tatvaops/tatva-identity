"use client";

import { useEffect, useMemo, useState, useSyncExternalStore, type ReactNode } from "react";
import { Clock3, RefreshCw, WifiOff } from "lucide-react";
import { OFFLINE_PATH } from "@/features/pwa/constants";
import { removeLocal, useLocalValue } from "@/features/pwa/local-store";
import {
  CARD_SWITCH_KEY,
  displayCheckUrl,
  formatSavedAt,
  newerCardSwitch,
  OFFLINE_CARD_KEY,
  parseCardSwitch,
  parseOfflineCard,
  type OfflineCard,
} from "@/features/pwa/offline-card";
import { qrModel } from "@/features/pwa/qr-path";
import { DEMO_DESCRIPTION, DEMO_LABEL } from "@/lib/domain/demo";
import { hueFromId, initialsFromName } from "@/lib/domain/passport-strength";
import { cn } from "@/lib/utils";

function subscribeOnline(onChange: () => void) {
  window.addEventListener("online", onChange);
  window.addEventListener("offline", onChange);
  return () => {
    window.removeEventListener("online", onChange);
    window.removeEventListener("offline", onChange);
  };
}

function useOnline(): boolean {
  return useSyncExternalStore(
    subscribeOnline,
    () => navigator.onLine,
    () => true,
  );
}

/** Keep the screen awake for a few minutes while a guard scans the code. Released when the page is hidden. */
const WAKE_MS = 3 * 60_000;

function useWakeLock(active: boolean) {
  useEffect(() => {
    if (!active || !("wakeLock" in navigator)) return;
    let sentinel: WakeLockSentinel | null = null;
    let stopped = false;
    const release = () => {
      const held = sentinel;
      sentinel = null;
      void held?.release().catch(() => undefined);
    };
    const acquire = async () => {
      if (stopped || sentinel || document.visibilityState !== "visible") return;
      try {
        const lock = await navigator.wakeLock.request("screen");
        if (stopped) void lock.release().catch(() => undefined);
        else sentinel = lock;
      } catch {
        // Battery saver or an older browser: the screen sleeps as usual.
      }
    };
    const onVisibility = () => {
      if (document.visibilityState === "visible") void acquire();
    };
    void acquire();
    document.addEventListener("visibilitychange", onVisibility);
    const timer = window.setTimeout(() => {
      stopped = true;
      release();
    }, WAKE_MS);
    return () => {
      stopped = true;
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisibility);
      release();
    };
  }, [active]);
}

/** Where "Reconnect" goes: the page that failed to load, or the passport when /offline was opened on purpose. */
const noopSubscribe = () => () => undefined;

function useReconnectHref(): string {
  return useSyncExternalStore(
    noopSubscribe,
    () => (window.location.pathname === OFFLINE_PATH ? "/passport" : window.location.href),
    () => "/passport",
  );
}

/**
 * The saved passport card, full screen, for a site gate with no signal: what
 * /offline shows, and what the service worker shows when a page cannot load.
 * Everything comes from this phone (see offline-card.ts); nothing is fetched.
 */
export function OfflineCardScreen({ cardEnabled, renderedAt }: Readonly<{ cardEnabled: boolean; renderedAt: number }>) {
  const rawCard = useLocalValue(OFFLINE_CARD_KEY);
  const rawSwitch = useLocalValue(CARD_SWITCH_KEY);
  const online = useOnline();
  const card = useMemo(() => parseOfflineCard(rawCard), [rawCard]);
  const cardOn = useMemo(
    () => newerCardSwitch({ on: cardEnabled, at: renderedAt }, parseCardSwitch(rawSwitch)).on,
    [cardEnabled, renderedAt, rawSwitch],
  );
  const loading = rawCard === undefined;
  const shown = cardOn ? card : null;
  useWakeLock(shown !== null);

  // Until this phone's storage has been read (server render, hydration) the page stays blank, never "no card".
  let content: ReactNode = <div aria-hidden className="flex-1" />;
  if (shown) content = <SavedCard card={shown} />;
  else if (!loading) content = <NoCard online={online} cardOn={cardOn} />;

  return (
    <div className="flex min-h-[100dvh] flex-col bg-white text-ink">
      <header className="border-b-2 border-ink/10">
        <div className="mx-auto flex w-full max-w-md items-center justify-between gap-3 px-4 py-3">
          <p className="font-display text-xl font-semibold tracking-[0.08em] text-ink">IDENTITI</p>
          <ConnectionPill online={online} loading={loading} saved={shown !== null} />
        </div>
      </header>
      <main id="main-content" tabIndex={-1} className="mx-auto flex w-full max-w-md flex-1 flex-col px-4 pt-5 focus:outline-none">
        {content}
        <Footer showRemove={shown !== null} />
      </main>
    </div>
  );
}

/**
 * "Offline" without a connection, or "Saved on this phone" while the saved card is shown. Online
 * with no card shown there is no pill: "Saved" would be false, and being online does not mean
 * IDENTITI can be reached, so "Online" could contradict the page.
 */
function ConnectionPill({ online, loading, saved }: Readonly<{ online: boolean; loading: boolean; saved: boolean }>) {
  if (loading) return null;
  if (online && !saved) return null;
  return (
    <p
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-bold uppercase tracking-[0.12em]",
        online ? "bg-[#f3f4f6] text-[#374151]" : "bg-amber-50 text-amber-800 ring-1 ring-amber-200",
      )}
    >
      <span aria-hidden className={cn("size-2 rounded-full", online ? "bg-verify" : "bg-amber-500")} />
      {online ? "Saved on this phone" : "Offline"}
    </p>
  );
}

function CardPhoto({ card }: Readonly<{ card: OfflineCard }>) {
  const [failed, setFailed] = useState(false);
  return (
    <div
      className="relative flex size-24 shrink-0 items-center justify-center overflow-hidden rounded-2xl text-3xl font-semibold text-white ring-2 ring-ink"
      style={{ background: `hsl(${hueFromId(card.handle)} 42% 38%)` }}
    >
      <span aria-hidden>{initialsFromName(card.name)}</span>
      {card.photo && !failed ? (
        // eslint-disable-next-line @next/next/no-img-element -- a data URL saved on the phone, nothing to optimise
        <img
          src={card.photo}
          alt={card.name}
          width={96}
          height={96}
          onError={() => setFailed(true)}
          className="absolute inset-0 h-full w-full object-cover"
        />
      ) : null}
    </div>
  );
}

function CardQr({ value }: Readonly<{ value: string }>) {
  const model = useMemo(() => qrModel(value), [value]);
  if (!model) return null;
  return (
    <svg
      viewBox={`0 0 ${model.size} ${model.size}`}
      role="img"
      aria-label="QR code for checking this passport"
      shapeRendering="crispEdges"
      className="mx-auto block aspect-square w-full max-w-[19rem]"
    >
      <rect width={model.size} height={model.size} fill="#ffffff" />
      <path d={model.path} fill="#0b1224" />
    </svg>
  );
}

function SavedCard({ card }: Readonly<{ card: OfflineCard }>) {
  const details = [card.city, `@${card.handle}`].filter(Boolean).join(" · ");
  return (
    <section aria-labelledby="saved-card-name" className="flex flex-col">
      <div className="flex items-center gap-4">
        <CardPhoto card={card} />
        <div className="min-w-0">
          <p className="flex flex-wrap items-center gap-2 text-xs font-bold uppercase tracking-[0.16em] text-[#374151]">
            Passport card
            {card.demo ? (
              <span
                title={DEMO_DESCRIPTION}
                className="rounded-md border border-amber-200 bg-amber-50 px-1.5 py-px text-[0.6875rem] font-medium normal-case tracking-normal text-amber-800"
              >
                {DEMO_LABEL}
                <span className="sr-only">: {DEMO_DESCRIPTION}</span>
              </span>
            ) : null}
          </p>
          <h1 id="saved-card-name" className="type-display mt-1 break-words text-[1.75rem] text-ink">
            {card.name}
          </h1>
          {card.role ? <p className="mt-0.5 break-words text-base font-medium leading-6 text-[#1f2937]">{card.role}</p> : null}
          <p className="mt-0.5 break-words text-sm leading-5 text-[#374151]">{details}</p>
        </div>
      </div>

      <figure className="mt-5 rounded-3xl border-2 border-ink/10 bg-white p-3 shadow-[0_1px_2px_rgb(15_23_42/0.05),0_12px_32px_-16px_rgb(15_23_42/0.25)] sm:p-4">
        <CardQr value={card.checkUrl} />
        <figcaption className="mt-2 text-center">
          <span className="block text-base font-semibold text-ink">Guard: scan to check this passport live</span>
          <span className="mt-1 block break-all text-xs leading-5 text-[#374151]">{displayCheckUrl(card.checkUrl)}</span>
        </figcaption>
      </figure>

      <p className="mt-4 flex items-start gap-2 text-sm leading-5 text-[#374151]">
        <Clock3 className="mt-0.5 size-4 shrink-0" aria-hidden />
        <span>
          Saved <time dateTime={card.savedAt}>{formatSavedAt(card.savedAt)}</time> — may be out of date
        </span>
      </p>
    </section>
  );
}

function NoCard({ online, cardOn }: Readonly<{ online: boolean; cardOn: boolean }>) {
  let title = online ? "Could not reach IDENTITI" : "You are offline";
  if (cardOn && online) title = "No card saved on this phone";
  return (
    <section aria-labelledby="offline-title" className="flex flex-1 flex-col justify-center py-8">
      <span aria-hidden className="grid size-14 place-items-center rounded-2xl bg-[#f3f4f6] text-ink">
        <WifiOff className="size-7" />
      </span>
      <h1 id="offline-title" className="type-display mt-4 text-[2rem] text-ink">
        {title}
      </h1>
      {cardOn ? (
        <>
          <p className="mt-3 text-lg leading-7 text-[#1f2937]">
            Save your passport card while you have signal, and it shows here at a site gate with none.
          </p>
          <ol className="mt-5 space-y-3 text-base leading-6 text-[#1f2937]">
            {["Connect to the internet and sign in.", "Open My passport.", "Tap “Save card for this phone”."].map((step, index) => (
              <li key={step} className="flex items-start gap-3">
                <span className="grid size-7 shrink-0 place-items-center rounded-full bg-ink text-sm font-semibold text-white">{index + 1}</span>
                <span className="pt-0.5">{step}</span>
              </li>
            ))}
          </ol>
        </>
      ) : (
        <p className="mt-3 text-lg leading-7 text-[#1f2937]">IDENTITI needs a connection to open this page. Check your signal and try again.</p>
      )}
    </section>
  );
}

function Footer({ showRemove }: Readonly<{ showRemove: boolean }>) {
  const href = useReconnectHref();
  const [confirming, setConfirming] = useState(false);

  useEffect(() => {
    if (!confirming) return;
    const timer = window.setTimeout(() => setConfirming(false), 4000);
    return () => window.clearTimeout(timer);
  }, [confirming]);

  function remove() {
    if (!confirming) {
      setConfirming(true);
      return;
    }
    removeLocal(OFFLINE_CARD_KEY);
    setConfirming(false);
  }

  return (
    <div className="mt-auto space-y-2 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-6">
      <a
        href={href}
        className="pressable flex min-h-14 w-full items-center justify-center gap-2 rounded-2xl border-2 border-ink bg-white px-5 text-base font-semibold text-ink outline-none hover:bg-[#f3f4f6] focus-visible:ring-4 focus-visible:ring-ring/50"
      >
        <RefreshCw className="size-5" aria-hidden />
        Reconnect
      </a>
      {showRemove ? (
        <button
          type="button"
          onClick={remove}
          className="flex min-h-11 w-full items-center justify-center rounded-xl text-sm font-medium text-[#374151] underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <span aria-live="polite">{confirming ? "Tap again to remove the card from this phone" : "Remove from this phone"}</span>
        </button>
      ) : null}
    </div>
  );
}
