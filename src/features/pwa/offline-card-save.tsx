"use client";

import { useMemo, useState } from "react";
import { CircleCheck, LoaderCircle, QrCode, Trash2, WifiOff } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { CARD_SAVED_EVENT, OFFLINE_PATH } from "@/features/pwa/constants";
import { removeLocal, useLocalValue, writeLocal } from "@/features/pwa/local-store";
import { buildOfflineCard, formatSavedAt, OFFLINE_CARD_KEY, parseOfflineCard } from "@/features/pwa/offline-card";
import { loadOwnOfflineCard } from "@/features/pwa/offline-card-action";
import { photoDataUrl } from "@/features/pwa/photo-data-url";
import { offlineReady } from "@/features/pwa/service-worker";
import { cn } from "@/lib/utils";

const ACTION = "h-11 gap-1.5 bg-white px-3.5 text-[13px] sm:h-9 [&_svg]:size-4";

/** Ask the browser to keep this site's storage under pressure. Firefox would ask the person, so it is left out. */
async function keepStorage() {
  try {
    if (!navigator.storage?.persist || /firefox/i.test(navigator.userAgent)) return;
    if (await navigator.storage.persisted()) return;
    await navigator.storage.persist();
  } catch {
    // Best effort only.
  }
}

/**
 * "Save card for this phone" on the owner's passport workspace: keeps the
 * member's public card (name, trade, city, photo, handle and the gate check
 * link) in this browser only, for /offline to show at a site gate with no
 * signal. Nothing is sent anywhere or stored on the server.
 */
export function OfflineCardSave({ className }: Readonly<{ className?: string }>) {
  const raw = useLocalValue(OFFLINE_CARD_KEY);
  const saved = useMemo(() => parseOfflineCard(raw), [raw]);
  const [busy, setBusy] = useState(false);

  async function save() {
    if (busy) return;
    setBusy(true);
    try {
      const result = await loadOwnOfflineCard();
      if (!result.ok) {
        toast.error("Card not saved", { description: result.message });
        return;
      }
      const photo = await photoDataUrl(result.card.photoUrl);
      const card = buildOfflineCard(result.card, { origin: window.location.origin, savedAt: new Date(), photo });
      if (!card || !writeLocal(OFFLINE_CARD_KEY, JSON.stringify(card))) {
        toast.error("This phone did not let IDENTITI save the card", {
          description: "Leave private browsing or free some space, then try again.",
        });
        return;
      }
      void keepStorage();
      toast.success(saved ? "Saved card updated" : "Card saved on this phone", {
        description: offlineReady()
          ? "With no signal, open IDENTITI in this browser and the card shows."
          : "Open it from this browser any time.",
        action: { label: "Open card", onClick: () => window.location.assign(OFFLINE_PATH) },
      });
      window.dispatchEvent(new Event(CARD_SAVED_EVENT));
    } catch {
      toast.error("Card not saved", { description: "Check your connection and try again." });
    } finally {
      setBusy(false);
    }
  }

  function remove() {
    removeLocal(OFFLINE_CARD_KEY);
    toast.success("Card removed from this phone");
  }

  return (
    <section
      aria-label="Passport card for this phone"
      className={cn(
        "flex flex-col gap-3 rounded-xl border border-border bg-surface-muted/70 p-3 sm:flex-row sm:items-center sm:gap-4 sm:p-3.5 print:hidden",
        className,
      )}
    >
      <div className="flex min-w-0 flex-1 items-start gap-3">
        <span
          aria-hidden
          className={cn(
            "grid size-10 shrink-0 place-items-center rounded-full",
            saved ? "bg-[color-mix(in_srgb,var(--verify)_12%,white)] text-verify" : "bg-secondary text-brand",
          )}
        >
          {saved ? <CircleCheck className="size-5" /> : <WifiOff className="size-5" />}
        </span>
        <div className="min-w-0">
          <p className="type-card text-foreground">{saved ? "Card saved on this phone" : "No signal at the site gate?"}</p>
          <p className="type-meta mt-0.5 leading-5">
            {saved ? (
              <>
                Saved <time dateTime={saved.savedAt}>{formatSavedAt(saved.savedAt)}</time>. Update it after you change your passport.
              </>
            ) : (
              "Keep your passport QR code on this phone and show it offline."
            )}
          </p>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2 sm:shrink-0 sm:justify-end">
        {saved ? (
          <>
            <Button asChild variant="outline" size="sm" className={ACTION}>
              <a href={OFFLINE_PATH}>
                <QrCode aria-hidden />
                Open card
              </a>
            </Button>
            <Button type="button" variant="outline" size="sm" className={ACTION} onClick={save} disabled={busy}>
              {busy ? <LoaderCircle className="animate-spin" aria-hidden /> : null}
              {busy ? "Updating" : "Update"}
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-11 gap-1.5 px-3 text-[13px] sm:h-9 [&_svg]:size-4"
              onClick={remove}
              aria-label="Remove the saved card from this phone"
            >
              <Trash2 aria-hidden />
              Remove
            </Button>
          </>
        ) : (
          <Button type="button" variant="outline" size="sm" className={ACTION} onClick={save} disabled={busy}>
            {busy ? <LoaderCircle className="animate-spin" aria-hidden /> : <QrCode aria-hidden />}
            {busy ? "Saving card" : "Save card for this phone"}
          </Button>
        )}
      </div>
    </section>
  );
}
