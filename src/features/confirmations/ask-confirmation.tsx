"use client";

import { useEffect, useState, useSyncExternalStore, useTransition, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Check, Link2, MessageCircle, Share2 } from "lucide-react";
import { toast } from "sonner";
import { PhotoFrame } from "@/components/identity/media-photo";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { controlClass, EditWindow, Field } from "@/features/profile/edit-field";
import { createConfirmationLink } from "@/lib/actions/work-confirmations";
import {
  CHECKS_RECORDED_BY,
  CONFIRMATION_LIMITS,
  CONFIRMATION_LINK_DAYS,
  confirmationShareText,
  greetingName,
  kindWord,
  SENT_TO_MAX,
  whatsappShareHref,
  type ConfirmationTarget,
} from "@/lib/domain/work-confirmation";

/** The role or photo a link is about, as plain data from the server (experienceTarget / photoTarget). */
export type AskTarget = ConfirmationTarget;

/** A link made a moment ago. The token exists only here: the database keeps its hash. */
export type FreshLink = { path: string; sentTo: string | null };

const noopSubscribe = () => () => undefined;

function useOrigin() {
  return useSyncExternalStore(
    noopSubscribe,
    () => window.location.origin,
    () => "",
  );
}

function useCanNativeShare() {
  return useSyncExternalStore(
    noopSubscribe,
    () => typeof navigator !== "undefined" && typeof navigator.share === "function",
    () => false,
  );
}

const SHARE_BUTTON = "h-11 w-full justify-center gap-2 sm:h-10 [&_svg]:size-4";

function ItemPreview({ target }: { target: AskTarget }) {
  return (
    <div className="flex items-start gap-3 rounded-lg border border-border bg-surface-muted/50 p-3">
      {target.kind === "photo" && target.imageUrl ? (
        <PhotoFrame src={target.imageUrl} alt={target.label} className="size-16 shrink-0 overflow-hidden rounded-md" />
      ) : null}
      <div className="min-w-0">
        <p className="type-micro text-muted-foreground">What they will see</p>
        <p className="mt-1 text-sm font-semibold break-words text-foreground">{target.label}</p>
        {target.meta ? <p className="mt-0.5 text-xs leading-5 text-muted-foreground">{target.meta}</p> : null}
      </div>
    </div>
  );
}

function ShareStep({ target, link, onDone }: { target: AskTarget; link: FreshLink; onDone: () => void }) {
  const origin = useOrigin();
  const canShare = useCanNativeShare();
  const [copied, setCopied] = useState(false);
  const url = `${origin}${link.path}`;
  const message = confirmationShareText({ greeting: greetingName(link.sentTo), kind: target.kind, itemLabel: target.label, url });

  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), 2400);
    return () => window.clearTimeout(timer);
  }, [copied]);

  async function copy() {
    const ok = await navigator.clipboard
      ?.writeText(url)
      .then(() => true)
      .catch(() => false);
    if (ok) {
      setCopied(true);
      toast.success("Link copied");
    } else {
      toast.error("Could not copy the link. Select it and copy it yourself.");
    }
  }

  async function share() {
    await navigator.share({ title: "Confirm my work on IDENTITI", text: message }).catch(() => undefined);
  }

  return (
    <EditWindow
      open
      onClose={onDone}
      title="Send the link"
      description={`Send it to ${link.sentTo ? link.sentTo : "the person who saw the work"}. Only one person can answer.`}
      footer={
        <Button type="button" className="h-11 flex-1 sm:h-10 sm:flex-none sm:px-6" onClick={onDone}>
          Done
        </Button>
      }
    >
      <ItemPreview target={target} />
      <div className="rounded-lg border border-border bg-white p-3">
        <p className="text-xs font-medium text-muted-foreground">Private link</p>
        <p className="mt-1 font-mono text-[13px] leading-5 break-all text-foreground select-all">{url}</p>
      </div>
      <div className="grid gap-2 sm:grid-cols-3">
        <Button
          type="button"
          className={SHARE_BUTTON}
          onClick={() => window.open(whatsappShareHref(message), "_blank", "noopener,noreferrer")}
          aria-label="Send on WhatsApp (opens in a new tab)"
        >
          <MessageCircle aria-hidden />
          WhatsApp
        </Button>
        <Button type="button" variant="outline" className={SHARE_BUTTON} onClick={copy}>
          {copied ? <Check aria-hidden className="text-verify" /> : <Link2 aria-hidden />}
          <span aria-live="polite">{copied ? "Copied" : "Copy link"}</span>
        </Button>
        {canShare ? (
          <Button type="button" variant="outline" className={SHARE_BUTTON} onClick={share}>
            <Share2 aria-hidden />
            Share…
          </Button>
        ) : null}
      </div>
      <ul className="space-y-1.5 text-xs leading-5 text-muted-foreground">
        <li>
          One person can answer. The link works for {CONFIRMATION_LINK_DAYS} days. You decide whether their answer shows on your passport.
        </li>
        <li>IDENTITI keeps no copy of this link. If you lose it, make a new one from the menu beside this {kindWord(target.kind)}.</li>
      </ul>
    </EditWindow>
  );
}

function AskStep({
  target,
  onClose,
  onCreated,
}: {
  target: AskTarget;
  onClose: () => void;
  onCreated: (link: FreshLink) => void;
}) {
  const router = useRouter();
  const [sentTo, setSentTo] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const tooLong = sentTo.length > SENT_TO_MAX;

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (tooLong) return;
    start(async () => {
      setError(null);
      try {
        const result = await createConfirmationLink({ itemKind: target.kind, itemId: target.id, sentTo });
        if (!result.ok) {
          setError(result.error);
          return;
        }
        onCreated({ path: result.path, sentTo: sentTo.trim() || null });
        router.refresh();
      } catch {
        setError("That didn't go through. Check your connection and try again.");
      }
    });
  }

  const word = kindWord(target.kind);
  return (
    <EditWindow
      open
      onClose={onClose}
      title={`Ask someone to confirm this ${word}`}
      description="You get a private link for one person who saw this work. They sign in, check what you wrote, and confirm or decline."
      onSubmit={submit}
      error={error}
      pending={pending}
      submitLabel="Create link"
      pendingLabel="Creating…"
      submitDisabled={tooLong}
    >
      <ItemPreview target={target} />
      <Field
        label="Who is this for?"
        optional
        hint="Only you see this. It reminds you who has the link."
        count={{ used: sentTo.length, max: SENT_TO_MAX }}
        error={tooLong ? `Keep it to ${SENT_TO_MAX} characters.` : null}
      >
        <Input
          className={controlClass}
          value={sentTo}
          onChange={(event) => setSentTo(event.target.value)}
          placeholder="Ravi, site supervisor at Shree Builders"
          autoComplete="off"
          aria-invalid={tooLong || undefined}
        />
      </Field>
      <ul className="list-disc space-y-1.5 pl-4 text-xs leading-5 text-muted-foreground">
        <li>Ask a supervisor, client or contractor who saw the work first-hand.</li>
        <li>Their name shows as &ldquo;Confirmed by&rdquo;, apart from checks by {CHECKS_RECORDED_BY}. It does not change any label.</li>
        <li>Editing this {word} later ends the link and any confirmation of it.</li>
        <li>Up to {CONFIRMATION_LIMITS.openLinksPerItem} open links at a time for each {word}.</li>
      </ul>
    </EditWindow>
  );
}

/**
 * Ask step, then share step. `link` opens straight on the share step (a link
 * renewed from the menu). Mounted only while open, so every opening starts clean.
 */
export function AskConfirmationDialog({
  target,
  link: initialLink = null,
  onClose,
}: {
  target: AskTarget;
  link?: FreshLink | null;
  onClose: () => void;
}) {
  const [link, setLink] = useState<FreshLink | null>(initialLink);
  return link ? (
    <ShareStep target={target} link={link} onDone={onClose} />
  ) : (
    <AskStep target={target} onClose={onClose} onCreated={setLink} />
  );
}
