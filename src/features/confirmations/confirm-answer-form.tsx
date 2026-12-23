"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { CircleCheck, UserCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { CheckRow, controlClass, Field, invalid, selectClass } from "@/features/profile/edit-field";
import { answerConfirmation, type ConfirmationAnswerResult } from "@/lib/actions/work-confirmations";
import {
  answerFromForm,
  CHECKS_RECORDED_BY,
  confirmFormSchema,
  kindWord,
  NOTE_MAX,
  ORGANISATION_TEXT_MAX,
  OTHER_ORGANISATION,
  RELATIONSHIP_CHOICE,
  RELATIONSHIPS,
  type ConfirmationItemKind,
} from "@/lib/domain/work-confirmation";
import { cn } from "@/lib/utils";

/**
 * The answer on /confirm/[token]: confirm with how you know the work, your
 * role and an optional note, or say you cannot confirm it. The database
 * decides whether the answer counts; this form only collects it.
 */

type Done = Extract<ConfirmationAnswerResult, { ok: true }>;

const FAILED = "That didn't go through. Check your connection and try again.";

function Finished({ done, requesterFirstName }: { done: Done; requesterFirstName: string }) {
  const confirmed = done.status === "confirmed";
  return (
    <div className="rounded-xl border border-border bg-white p-5 text-center shadow-[var(--shadow-card)] sm:p-6" role="status">
      <CircleCheck className="mx-auto size-8 text-verify" strokeWidth={1.75} aria-hidden />
      <h2 className="type-section mt-3">{confirmed ? "Thank you. Your confirmation is saved." : "Thank you for answering."}</h2>
      <p className="mx-auto mt-2 max-w-sm text-sm leading-6 text-text-secondary">
        {confirmed
          ? `${requesterFirstName} decides whether it shows on their passport. You can withdraw it from your own passport at any time.`
          : `${requesterFirstName} will see that you could not confirm it. Nothing about it shows on their passport.`}
      </p>
      <div className="mt-5 flex flex-col gap-2 sm:flex-row sm:justify-center">
        {done.passportHref ? (
          <Button asChild className="h-11 sm:h-10">
            <Link href={done.passportHref}>View {requesterFirstName}&rsquo;s passport</Link>
          </Button>
        ) : null}
        <Button asChild variant="outline" className="h-11 sm:h-10">
          <Link href="/passport?section=references">Your passport</Link>
        </Button>
      </div>
    </div>
  );
}

function DeclinePanel({
  token,
  requesterFirstName,
  onBack,
  onDone,
}: {
  token: string;
  requesterFirstName: string;
  onBack: () => void;
  onDone: (done: Done) => void;
}) {
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const tooLong = note.trim().length > NOTE_MAX;

  function decline() {
    if (tooLong) return;
    start(async () => {
      setError(null);
      try {
        const result = await answerConfirmation({ answer: "decline", token, note: note.trim() || undefined });
        if (result.ok) onDone(result);
        else setError(result.error);
      } catch {
        setError(FAILED);
      }
    });
  }

  return (
    <section aria-labelledby="decline-title" className="space-y-4 rounded-xl border border-border bg-white p-4 shadow-[var(--shadow-card)] sm:p-5">
      <div>
        <h2 id="decline-title" className="type-section">
          You can&rsquo;t confirm this?
        </h2>
        <p className="mt-1 text-sm leading-6 text-text-secondary">
          That is a useful answer too. {requesterFirstName} sees that you declined. Nothing shows on their passport.
        </p>
      </div>
      <Field
        label={`A note for ${requesterFirstName}`}
        optional
        hint={`Only ${requesterFirstName} and you see this.`}
        count={{ used: note.trim().length, max: NOTE_MAX }}
        error={tooLong ? `Keep the note to ${NOTE_MAX} characters.` : null}
      >
        <Textarea
          rows={3}
          value={note}
          onChange={(event) => setNote(event.target.value)}
          placeholder="For example: I was not on that site at the time."
          aria-invalid={tooLong || undefined}
        />
      </Field>
      {error ? (
        <p className="text-sm leading-5 text-destructive" role="alert">
          {error}
        </p>
      ) : null}
      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button type="button" variant="outline" className="h-11 sm:h-10" onClick={onBack} disabled={pending}>
          Back
        </Button>
        <Button type="button" variant="destructive" className="h-11 sm:h-10" onClick={decline} disabled={pending || tooLong}>
          {pending ? "Sending…" : "Decline"}
        </Button>
      </div>
    </section>
  );
}

export function ConfirmAnswerForm({
  token,
  kind,
  requesterFirstName,
  viewerName,
  organisations,
}: Readonly<{
  token: string;
  kind: ConfirmationItemKind;
  requesterFirstName: string;
  /** The signed-in person's own name, as it will show. */
  viewerName: string;
  /** Organisations the person created or belongs to; the only ones they may name. */
  organisations: ReadonlyArray<{ id: string; name: string }>;
}>) {
  const [mode, setMode] = useState<"confirm" | "decline">("confirm");
  const [done, setDone] = useState<Done | null>(null);
  const [serverError, setServerError] = useState<string | null>(null);
  const form = useForm({
    resolver: zodResolver(confirmFormSchema),
    defaultValues: {
      relationship: "",
      role: "",
      organisationChoice: organisations.length > 0 ? "" : OTHER_ORGANISATION,
      organisationText: "",
      note: "",
      firstHand: false,
    },
  });
  const errors = form.formState.errors;
  const relationship = useWatch({ control: form.control, name: "relationship" });
  const organisationChoice = useWatch({ control: form.control, name: "organisationChoice" });
  const note = useWatch({ control: form.control, name: "note" }) ?? "";
  const word = kindWord(kind);

  if (done) return <Finished done={done} requesterFirstName={requesterFirstName} />;
  if (mode === "decline") {
    return (
      <DeclinePanel
        token={token}
        requesterFirstName={requesterFirstName}
        onBack={() => setMode("confirm")}
        onDone={setDone}
      />
    );
  }

  const submit = form.handleSubmit(async (values) => {
    setServerError(null);
    try {
      const result = await answerConfirmation(answerFromForm(token, values));
      if (result.ok) setDone(result);
      else setServerError(result.error);
    } catch {
      setServerError(FAILED);
    }
  });

  return (
    <form onSubmit={submit} noValidate className="space-y-5" aria-labelledby="confirm-form-title">
      <h2 id="confirm-form-title" className="sr-only">
        Your answer
      </h2>
      <fieldset className="min-w-0">
        <legend className="text-sm font-medium text-foreground">How do you know this {word}?</legend>
        <div className="mt-2 grid gap-2 sm:grid-cols-2">
          {RELATIONSHIPS.map((value) => (
            <label
              key={value}
              className={cn(
                "flex min-h-14 cursor-pointer items-start gap-3 rounded-lg border bg-white p-3 transition-colors duration-150 motion-reduce:transition-none",
                "has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring",
                relationship === value ? "border-brand bg-secondary" : "border-border hover:border-border-strong",
              )}
            >
              <input
                type="radio"
                value={value}
                className="mt-0.5 size-4 shrink-0 accent-[var(--brand)]"
                {...form.register("relationship")}
              />
              <span className="min-w-0">
                <span className="block text-sm font-medium text-foreground">{RELATIONSHIP_CHOICE[value].label}</span>
                <span className="mt-0.5 block text-xs leading-5 text-muted-foreground">{RELATIONSHIP_CHOICE[value].hint}</span>
              </span>
            </label>
          ))}
        </div>
        {errors.relationship ? (
          <p className="mt-1.5 text-xs leading-5 text-destructive" role="alert">
            {errors.relationship.message}
          </p>
        ) : null}
      </fieldset>

      <Field label="Your role" hint="What you did on this work, for example Site engineer or Home owner." error={errors.role?.message}>
        <Input
          className={controlClass}
          autoComplete="organization-title"
          placeholder="Site engineer"
          {...invalid(errors.role)}
          {...form.register("role")}
        />
      </Field>

      {organisations.length > 0 ? (
        <Field label="Company" optional hint="Only companies you belong to on IDENTITI are listed here.">
          <select className={selectClass} {...form.register("organisationChoice")}>
            <option value="">No company</option>
            {organisations.map((organisation) => (
              <option key={organisation.id} value={organisation.id}>
                {organisation.name}
              </option>
            ))}
            <option value={OTHER_ORGANISATION}>Another company…</option>
          </select>
        </Field>
      ) : null}
      {organisationChoice === OTHER_ORGANISATION ? (
        <Field
          label="Company name"
          optional
          hint="A typed name shows as stated, without a link."
          error={errors.organisationText?.message}
        >
          <Input
            className={controlClass}
            autoComplete="organization"
            placeholder="Shree Builders"
            maxLength={ORGANISATION_TEXT_MAX + 20}
            {...invalid(errors.organisationText)}
            {...form.register("organisationText")}
          />
        </Field>
      ) : null}

      <Field
        label="A short note"
        optional
        hint="Shows with your confirmation. For example what you saw them do."
        count={{ used: note.trim().length, max: NOTE_MAX }}
        error={errors.note?.message}
      >
        <Textarea rows={3} placeholder="Ran the slab pour on Tower B, careful with levels." {...invalid(errors.note)} {...form.register("note")} />
      </Field>

      <div>
        <CheckRow input={<input type="checkbox" {...form.register("firstHand")} />}>
          I saw this work myself, and what I say here is true.
        </CheckRow>
        {errors.firstHand ? (
          <p className="mt-1 text-xs leading-5 text-destructive" role="alert">
            {errors.firstHand.message}
          </p>
        ) : null}
        <p className="mt-1.5 text-xs leading-5 text-muted-foreground">
          Your answer shows as &ldquo;Confirmed by {viewerName}&rdquo; with a link to your passport. It is your statement, not a
          check by {CHECKS_RECORDED_BY}.
        </p>
      </div>

      {serverError ? (
        <p className="text-sm leading-5 text-destructive" role="alert">
          {serverError}
        </p>
      ) : null}

      <div className="sticky bottom-0 -mx-4 flex flex-col gap-2 border-t border-border bg-white/95 px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur supports-[backdrop-filter]:bg-white/85 sm:static sm:mx-0 sm:flex-row-reverse sm:justify-start sm:border-0 sm:bg-transparent sm:p-0 sm:backdrop-blur-none">
        <Button type="submit" className="h-11 gap-2 sm:h-10 sm:px-5" disabled={form.formState.isSubmitting}>
          <UserCheck aria-hidden />
          {form.formState.isSubmitting ? "Saving…" : `Confirm this ${word}`}
        </Button>
        <Button
          type="button"
          variant="ghost"
          className="h-11 sm:h-10"
          disabled={form.formState.isSubmitting}
          onClick={() => {
            setServerError(null);
            setMode("decline");
          }}
        >
          I can&rsquo;t confirm this
        </Button>
      </div>
    </form>
  );
}
