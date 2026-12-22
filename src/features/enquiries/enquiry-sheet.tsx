"use client";

import { useState, type ComponentProps, type ReactNode } from "react";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { FileText, Info, Loader2, MapPin, PhoneCall, Plus, Send, type LucideIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { CheckRow, controlClass, EditWindow, Field, footerButtonClass, invalid } from "@/features/profile/edit-field";
import { sendEnquiry, type EnquirySendResult } from "@/lib/actions/enquiries";
import {
  ASK_COPY,
  BUDGET_LABELS,
  CITY_MAX,
  ENQUIRY_ASKS,
  ENQUIRY_BUDGETS,
  ENQUIRY_REPLY_VIA,
  ENQUIRY_TIMINGS,
  enquiryFormSchema,
  formatEnquiryMessage,
  NEED_MAX,
  normaliseMobile,
  NOT_A_QUOTE,
  NOTE_MAX,
  PHONE_INPUT_MAX,
  REPLY_VIA_LABELS,
  REQUEST_FAILED,
  TIMING_LABELS,
  type EnquiryAsk,
  type EnquiryFormValues,
  type EnquiryTargetKind,
} from "@/lib/domain/enquiry";
import { cn } from "@/lib/utils";

/** Who the request goes to, and the published service, product or person service it came from. Plain data. */
export type EnquirySheetTarget = Readonly<{
  kind: EnquiryTargetKind;
  id: string;
  name: string;
  serviceId?: string | null;
  productId?: string | null;
  profileServiceId?: string | null;
}>;

export type EnquirySheetProps = Readonly<{
  open: boolean;
  onClose: () => void;
  target: EnquirySheetTarget;
  /** The signed-in member, for the number they chose to remember on this device. */
  viewerId: string;
  defaultAsk?: EnquiryAsk;
  /** Starts "What is it about?" (a service or product name). */
  defaultNeed?: string | null;
  /** The viewer's own city, to start "Where". */
  defaultCity?: string | null;
  /** Services or products on the page, offered as one-tap answers to "What is it about?". */
  needSuggestions?: readonly string[];
  /** Places the page serves, offered as one-tap answers to "Where". */
  placeSuggestions?: readonly string[];
  onSent: (result: Extract<EnquirySendResult, { ok: true }>) => void;
}>;

const ASK_ICONS: Record<EnquiryAsk, LucideIcon> = { callback: PhoneCall, site_visit: MapPin, details: FileText };

const CHIP = cn(
  "inline-flex min-h-11 cursor-pointer select-none items-center gap-1.5 rounded-full border px-3.5 text-[13px] leading-5",
  "transition-colors duration-150 motion-reduce:transition-none sm:min-h-9",
  "has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring has-[:focus-visible]:ring-offset-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
);
const CHIP_ON = "border-brand bg-secondary font-medium text-brand";
const CHIP_OFF = "border-border bg-white text-text-secondary hover:border-border-strong hover:text-foreground";

/** A radio shown as a pill; the input stays in the page for keyboards and screen readers. */
function RadioChip({ checked, children, ...input }: Readonly<{ checked: boolean; children: ReactNode }> & ComponentProps<"input">) {
  return (
    <label className={cn(CHIP, checked ? CHIP_ON : CHIP_OFF)}>
      <input type="radio" className="sr-only" {...input} />
      {children}
    </label>
  );
}

/** One-tap answer that fills a text field. */
function SuggestionChip({ label, onPick }: Readonly<{ label: string; onPick: () => void }>) {
  return (
    <button type="button" onClick={onPick} className={cn(CHIP, CHIP_OFF, "max-w-full")}>
      <Plus className="size-3 shrink-0" aria-hidden />
      <span className="truncate">{label}</span>
    </button>
  );
}

function ChoiceGroup({
  legend,
  optional = false,
  error,
  children,
}: Readonly<{ legend: string; optional?: boolean; error?: string; children: ReactNode }>) {
  return (
    <fieldset className="min-w-0">
      <legend className="mb-2 text-sm font-medium text-foreground">
        {legend}
        {optional ? <span className="ml-1.5 text-xs font-normal text-muted-foreground">Optional</span> : null}
      </legend>
      <div className="flex flex-wrap gap-2">{children}</div>
      {error ? (
        <p className="mt-1.5 text-xs leading-5 text-destructive" role="alert">
          {error}
        </p>
      ) : null}
    </fieldset>
  );
}

function uniqueSuggestions(values: readonly string[] | undefined, max: number): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of values ?? []) {
    const value = raw.replace(/\s+/g, " ").trim();
    const key = value.toLowerCase();
    if (!value || value.length > NEED_MAX || seen.has(key)) continue;
    seen.add(key);
    out.push(value);
    if (out.length === max) break;
  }
  return out;
}

const PHONE_KEY = "identiti:enquiry-phone:";

function readRememberedPhone(viewerId: string): string | null {
  try {
    return window.localStorage.getItem(PHONE_KEY + viewerId);
  } catch {
    return null;
  }
}

function rememberPhone(viewerId: string, phone: string | null) {
  try {
    if (phone) window.localStorage.setItem(PHONE_KEY + viewerId, phone);
    else window.localStorage.removeItem(PHONE_KEY + viewerId);
  } catch {
    // Private windows refuse storage; the request has still gone.
  }
}

/**
 * The request sheet: what is asked (callback, site visit or details), what it
 * is about, where, when, an optional budget band, how to reply and an
 * optional note. One server call sends it; the database checks everything
 * again. Says plainly that it is not a quote or a booking.
 */
export function EnquirySheet({
  open,
  onClose,
  target,
  viewerId,
  defaultAsk = "callback",
  defaultNeed,
  defaultCity,
  needSuggestions,
  placeSuggestions,
  onSent,
}: EnquirySheetProps) {
  const [serverError, setServerError] = useState<string | null>(null);
  const [noteOpen, setNoteOpen] = useState(false);
  // The sheet only renders in the browser, after a tap, so the device's storage can be read here.
  // A number is kept only when the member ticked "Remember this number on this device".
  const [keptPhone] = useState(() => readRememberedPhone(viewerId));
  const [remember, setRemember] = useState(() => Boolean(keptPhone));
  const form = useForm({
    resolver: zodResolver(enquiryFormSchema),
    defaultValues: {
      ask: defaultAsk,
      need: defaultNeed?.replace(/\s+/g, " ").trim().slice(0, NEED_MAX) ?? "",
      city: defaultCity?.trim().slice(0, CITY_MAX) ?? "",
      timing: "flexible",
      budget: "",
      replyVia: "identiti",
      phone: keptPhone ?? "",
      note: "",
    } satisfies EnquiryFormValues,
  });
  const errors = form.formState.errors;
  const pending = form.formState.isSubmitting;
  const values = useWatch({ control: form.control }) as Partial<EnquiryFormValues>;
  const ask = values.ask ?? defaultAsk;
  const replyVia = values.replyVia ?? "identiti";
  const name = target.name;
  const needs = uniqueSuggestions(needSuggestions, 4);
  const places = uniqueSuggestions(placeSuggestions, 4);

  const revalidate = form.formState.isSubmitted;
  function pick(field: "need" | "city", value: string) {
    form.setValue(field, value, { shouldDirty: true, shouldValidate: revalidate });
    setServerError(null);
  }

  const submit = form.handleSubmit(async (data) => {
    setServerError(null);
    let result: EnquirySendResult;
    try {
      result = await sendEnquiry({
        ...data,
        target: { kind: target.kind, id: target.id },
        serviceId: target.serviceId ?? null,
        productId: target.productId ?? null,
        profileServiceId: target.profileServiceId ?? null,
      });
    } catch {
      setServerError(REQUEST_FAILED);
      return;
    }
    if (!result.ok) {
      setServerError(result.error);
      return;
    }
    if (data.replyVia !== "identiti") rememberPhone(viewerId, remember ? normaliseMobile(data.phone) : null);
    onSent(result);
  });

  const preview = formatEnquiryMessage({
    ask,
    need: values.need?.trim() || "…",
    city: values.city,
    timing: values.timing ?? "flexible",
    budget: values.budget || null,
    replyVia,
    mobile: replyVia === "identiti" ? null : normaliseMobile(values.phone ?? ""),
    note: values.note,
  });
  const needLength = values.need?.trim().length ?? 0;
  const noteLength = values.note?.trim().length ?? 0;

  return (
    <EditWindow
      open={open}
      onClose={onClose}
      title={`Ask ${name}`}
      description={`Say what you need. ${name} replies in your IDENTITI messages, or by phone if you choose.`}
      onSubmit={submit}
      error={serverError}
      footer={
        <>
          <Button type="button" variant="outline" className={footerButtonClass} onClick={onClose} disabled={pending}>
            Cancel
          </Button>
          <Button type="submit" className={footerButtonClass} disabled={pending}>
            {pending ? <Loader2 className="motion-safe:animate-spin" aria-hidden /> : <Send aria-hidden />}
            {pending ? "Sending…" : "Send request"}
          </Button>
        </>
      }
    >
      <fieldset className="min-w-0">
        <legend className="mb-2 text-sm font-medium text-foreground">What would you like?</legend>
        <div className="grid grid-cols-3 gap-2">
          {ENQUIRY_ASKS.map((value) => {
            const Icon = ASK_ICONS[value];
            const checked = ask === value;
            return (
              <label
                key={value}
                className={cn(
                  "flex min-h-[4.25rem] cursor-pointer flex-col items-center justify-center gap-1.5 rounded-lg border px-1.5 py-2 text-center text-[13px] leading-4",
                  "transition-colors duration-150 motion-reduce:transition-none has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring",
                  checked ? "border-brand bg-secondary font-medium text-brand" : "border-border bg-white text-text-secondary hover:border-border-strong",
                )}
              >
                <input type="radio" value={value} className="sr-only" {...form.register("ask")} />
                <Icon className="size-4" aria-hidden />
                {ASK_COPY[value].label}
              </label>
            );
          })}
        </div>
      </fieldset>

      <div className="space-y-2">
        <Field label="What is it about?" error={errors.need?.message} count={{ used: needLength, max: NEED_MAX }}>
          <Input
            className={controlClass}
            placeholder="For example: modular kitchen for a 2BHK"
            autoComplete="off"
            enterKeyHint="next"
            {...invalid(errors.need)}
            {...form.register("need", { onChange: () => setServerError(null) })}
          />
        </Field>
        {needs.length > 0 ? (
          <div className="flex flex-wrap gap-2" role="group" aria-label="Fill in from this page">
            {needs.map((value) => (
              <SuggestionChip key={value} label={value} onPick={() => pick("need", value)} />
            ))}
          </div>
        ) : null}
      </div>

      <div className="space-y-2">
        <Field
          label={ask === "site_visit" ? "Site location" : "Where"}
          optional={ask !== "site_visit"}
          error={errors.city?.message}
          hint={ask === "site_visit" ? "Area and city are enough. Share the exact address in the conversation." : undefined}
        >
          <Input
            className={controlClass}
            placeholder="Area and city, for example Whitefield, Bengaluru"
            autoComplete="address-level2"
            enterKeyHint="next"
            {...invalid(errors.city)}
            {...form.register("city", { onChange: () => setServerError(null) })}
          />
        </Field>
        {places.length > 0 ? (
          <div className="flex flex-wrap gap-2" role="group" aria-label="Places this page serves">
            {places.map((value) => (
              <SuggestionChip key={value} label={value} onPick={() => pick("city", value)} />
            ))}
          </div>
        ) : null}
      </div>

      <ChoiceGroup legend="When do you need it?" error={errors.timing?.message}>
        {ENQUIRY_TIMINGS.map((value) => (
          <RadioChip key={value} value={value} checked={values.timing === value} {...form.register("timing")}>
            {TIMING_LABELS[value]}
          </RadioChip>
        ))}
      </ChoiceGroup>

      <ChoiceGroup legend="Budget" optional>
        <RadioChip value="" checked={!values.budget} {...form.register("budget")}>
          Not sure yet
        </RadioChip>
        {ENQUIRY_BUDGETS.map((value) => (
          <RadioChip key={value} value={value} checked={values.budget === value} {...form.register("budget")}>
            {BUDGET_LABELS[value]}
          </RadioChip>
        ))}
      </ChoiceGroup>

      <div className="space-y-3">
        <ChoiceGroup legend="How should they reach you?" error={errors.replyVia?.message}>
          {ENQUIRY_REPLY_VIA.map((value) => (
            <RadioChip key={value} value={value} checked={replyVia === value} {...form.register("replyVia")}>
              {REPLY_VIA_LABELS[value]}
            </RadioChip>
          ))}
        </ChoiceGroup>
        {replyVia === "identiti" ? null : (
          <div className="space-y-1">
            <Field
              label={replyVia === "whatsapp" ? "WhatsApp number" : "Mobile number"}
              error={errors.phone?.message}
              hint={`Only ${name} sees it, in this request.`}
            >
              <Input
                className={controlClass}
                type="tel"
                inputMode="tel"
                autoComplete="tel"
                maxLength={PHONE_INPUT_MAX}
                placeholder="98450 12345"
                {...invalid(errors.phone)}
                {...form.register("phone", { onChange: () => setServerError(null) })}
              />
            </Field>
            <CheckRow
              input={<input type="checkbox" checked={remember} onChange={(event) => setRemember(event.target.checked)} />}
            >
              Remember this number on this device
            </CheckRow>
          </div>
        )}
      </div>

      {noteOpen ? (
        <Field label="Note" optional error={errors.note?.message} count={{ used: noteLength, max: NOTE_MAX }}>
          <Textarea
            rows={4}
            autoFocus
            placeholder="Size, materials, access to the site, or anything else that helps."
            {...invalid(errors.note)}
            {...form.register("note")}
          />
        </Field>
      ) : (
        <Button type="button" variant="ghost" className="-ml-2 h-11 px-2 text-sm sm:h-9" onClick={() => setNoteOpen(true)}>
          <Plus aria-hidden />
          Add a note
        </Button>
      )}

      <details className="group rounded-lg border border-border bg-surface-muted/50 px-3 py-2.5 [&_summary::-webkit-details-marker]:hidden">
        <summary className="flex min-h-11 cursor-pointer items-center text-sm font-medium text-foreground marker:content-none sm:min-h-8">
          What {name} will receive
        </summary>
        <p className="mt-2 text-[13px] leading-5 break-words whitespace-pre-line text-text-secondary">{preview}</p>
      </details>

      <p className="flex gap-2 rounded-md bg-surface-muted px-3 py-2.5 text-xs leading-5 text-muted-foreground">
        <Info className="mt-0.5 size-3.5 shrink-0" aria-hidden />
        <span>
          {name} sees your name, your passport and what you write here. Your number is shared only if you choose a call or WhatsApp.
          IDENTITI operators can read requests to keep the network safe, with numbers hidden. {NOT_A_QUOTE}
        </span>
      </p>
    </EditWindow>
  );
}
