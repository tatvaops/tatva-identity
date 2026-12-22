"use client";

/**
 * Features:
 * - messaging-smart-composer: auto-growing textarea, Enter to send / Shift+Enter for a
 *   new line (keyboards with a fine pointer only), live length counter near the
 *   server's 4,000 character limit.
 * - messaging-draft-autosave: the text is kept per thread until it is sent.
 */
import { useEffect, useLayoutEffect, useRef, useState, useTransition } from "react";
import { SendHorizontal } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { sendMessage } from "@/lib/actions/network";
import { MESSAGE_MAX_LENGTH, composerLimit } from "@/lib/domain/messaging-ui-inbox";
import { clearDraft, useStoredDraft, writeDraft } from "@/features/messaging/thread-drafts";
import { cn } from "@/lib/utils";

const MAX_TEXTAREA_PX = 168;

export function MessageComposer({
  conversationId,
  selfId,
  peerName,
  smart = true,
  drafts = true,
  onSent,
  onError,
  className,
}: Readonly<{
  conversationId: string;
  selfId: string;
  peerName?: string | null;
  smart?: boolean;
  drafts?: boolean;
  onSent: () => void;
  onError: (message: string | null) => void;
  /** Extra classes for the bar. */
  className?: string;
}>) {
  const stored = useStoredDraft(selfId, conversationId, drafts);
  const [edited, setEdited] = useState<string | null>(null);
  const text = edited ?? stored;
  const [pending, start] = useTransition();
  const area = useRef<HTMLTextAreaElement>(null);
  const limit = composerLimit(text);
  const restored = drafts && edited === null && stored.trim().length > 0;

  // Grow with the content up to ~7 lines, then scroll inside the field.
  useLayoutEffect(() => {
    const el = area.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, MAX_TEXTAREA_PX)}px`;
    el.style.overflowY = el.scrollHeight > MAX_TEXTAREA_PX ? "auto" : "hidden";
  }, [text, smart]);

  // Keep focus in the composer after a send so a conversation can continue by keyboard.
  useEffect(() => {
    if (!pending && edited === "") area.current?.focus({ preventScroll: true });
  }, [pending, edited]);

  function update(value: string) {
    setEdited(value);
    if (drafts) writeDraft(selfId, conversationId, value);
  }

  function submit() {
    if (pending || !limit.canSend) return;
    const body = text;
    start(async () => {
      const result = await sendMessage(conversationId, body);
      if (!result.ok) {
        onError(result.error);
        return;
      }
      setEdited("");
      if (drafts) clearDraft(selfId, conversationId);
      onError(null);
      onSent();
    });
  }

  const placeholder = peerName ? `Message ${peerName}` : "Write a message";

  return (
    <form
      className={cn("shrink-0 border-t border-border bg-white p-2.5 sm:p-3", className)}
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
    >
      <div className="flex items-end gap-2">
        <label className="sr-only" htmlFor={`message-body-${conversationId}`}>
          {placeholder}
        </label>
        {smart ? (
          <textarea
            ref={area}
            id={`message-body-${conversationId}`}
            value={text}
            rows={1}
            onChange={(e) => update(e.target.value)}
            onKeyDown={(e) => {
              if (e.key !== "Enter" || e.shiftKey || e.altKey || e.nativeEvent.isComposing) return;
              // Touch keyboards keep Enter as a new line; the Send button sends.
              if (window.matchMedia("(pointer: coarse)").matches && !e.metaKey && !e.ctrlKey) return;
              e.preventDefault();
              submit();
            }}
            placeholder={placeholder}
            autoComplete="off"
            enterKeyHint="send"
            readOnly={pending}
            aria-describedby={`composer-hint-${conversationId}`}
            aria-invalid={limit.over || undefined}
            className={cn(
              "block max-h-[168px] min-h-11 w-full min-w-0 flex-1 resize-none rounded-2xl border border-input bg-surface-muted px-3.5 py-[11px] text-[15px] leading-[1.35rem] text-foreground outline-none transition-colors placeholder:text-muted-foreground focus-visible:bg-white focus-visible:ring-2 focus-visible:ring-ring sm:text-sm",
              limit.over && "border-destructive focus-visible:ring-destructive",
            )}
          />
        ) : (
          <Input
            id={`message-body-${conversationId}`}
            value={text}
            onChange={(e) => update(e.target.value)}
            placeholder={placeholder}
            autoComplete="off"
            enterKeyHint="send"
            disabled={pending}
            className="h-11 rounded-md bg-surface-muted px-3.5 text-[15px] focus-visible:bg-white sm:text-sm"
          />
        )}
        <Button
          type="submit"
          size="icon"
          className="size-11 shrink-0 rounded-full"
          disabled={pending || !limit.canSend}
          aria-busy={pending}
          aria-label={pending ? "Sending" : "Send message"}
        >
          <SendHorizontal aria-hidden />
        </Button>
      </div>
      <ComposerHints id={`composer-hint-${conversationId}`} smart={smart} restored={restored} limit={limit} />
    </form>
  );
}

/** Keyboard hint (fine pointers only), "Draft restored", and the length counter near the limit. */
function ComposerHints({
  id,
  smart,
  restored,
  limit,
}: Readonly<{ id: string; smart: boolean; restored: boolean; limit: ReturnType<typeof composerLimit> }>) {
  const counter = smart && limit.showCounter;
  // With only the keyboard hint to show, a touch screen would get a blank strip: hide the row there.
  const hintOnly = !restored && !counter;
  return (
    <div
      id={id}
      className={cn(
        "mt-1 flex min-h-4 items-center justify-between gap-3 px-1 text-[11px] leading-4 text-muted-foreground empty:hidden",
        hintOnly && "[@media(pointer:coarse)]:hidden",
      )}
    >
      {smart ? (
        <span className="hidden [@media(pointer:fine)]:inline">
          <kbd className="font-sans font-semibold text-text-secondary">Enter</kbd> to send ·{" "}
          <kbd className="font-sans font-semibold text-text-secondary">Shift + Enter</kbd> for a new line
        </span>
      ) : null}
      {restored ? <span className="text-brand">Draft restored</span> : null}
      {counter ? (
        <span
          className={cn("ml-auto tabular-nums", limit.over ? "font-semibold text-destructive" : "text-warning")}
          aria-live="polite"
        >
          {limit.over
            ? `${Math.abs(limit.remaining).toLocaleString("en-IN")} over the ${MESSAGE_MAX_LENGTH.toLocaleString("en-IN")} limit`
            : `${limit.remaining.toLocaleString("en-IN")} characters left`}
        </span>
      ) : null}
    </div>
  );
}
