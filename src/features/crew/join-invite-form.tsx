"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from "react";
import { Check, UserRoundPen } from "lucide-react";
import { InitialsAvatar } from "@/components/identity/visuals";
import { Button } from "@/components/ui/button";
import { fieldBase } from "@/components/ui/input";
import { acceptCrewInvite } from "@/lib/actions/crew-invites";
import { signOut } from "@/lib/actions/network";
import { MONTH_CHOICES, crewJoinCopy, crewJoinPath, isFutureMonth, type CrewJoinCopy } from "@/lib/domain/crew-invites";
import { cn } from "@/lib/utils";

/**
 * The signed-in half of /join/<token>: who is joining, when they started,
 * whether they show on the team page and whether this becomes their current
 * workplace. Everything here is plain data from the server; the time checks
 * run only when the form is sent, never while rendering.
 */

/** The signed-in person, prepared on the server. */
export type JoinViewer = {
  id: string;
  /** The passport name, or "" while the profile has none yet. */
  name: string;
  /** False until the person has given their name in onboarding. */
  named: boolean;
  /** "@ravi-kumar", or null without a public handle. */
  handleLabel: string | null;
  avatarPath: string | null;
  hue: number;
  initials: string;
  /** The organisation the passport names as the current workplace, if any. */
  currentWorkplace: string | null;
};

type JoinOrganisation = {
  name: string;
  /** "Sharma Constructions'" */
  possessive: string;
  /** The organisation's public page. */
  href: string;
  /** It has a GST or KYC check, so it can confirm roles. */
  canConfirm: boolean;
};

const SELECT = cn(fieldBase, "h-11 px-3 text-base sm:h-10 sm:text-sm");

function CheckRow({
  id,
  checked,
  onChange,
  disabled,
  label,
  hint,
}: {
  id: string;
  checked: boolean;
  onChange: (value: boolean) => void;
  disabled: boolean;
  label: ReactNode;
  hint: ReactNode;
}) {
  return (
    <div className="flex gap-3 py-1">
      <input
        id={id}
        type="checkbox"
        className="mt-3 size-5 shrink-0 accent-brand sm:mt-2.5 sm:size-4"
        checked={checked}
        disabled={disabled}
        aria-describedby={`${id}-hint`}
        onChange={(event) => onChange(event.target.checked)}
      />
      <div className="min-w-0 flex-1">
        <label htmlFor={id} className="flex min-h-11 cursor-pointer items-center text-sm font-medium text-foreground sm:min-h-9">
          {label}
        </label>
        <p id={`${id}-hint`} className="-mt-1.5 text-xs leading-5 text-muted-foreground sm:-mt-1">
          {hint}
        </p>
      </div>
    </div>
  );
}

function JoinedPanel({ copy, organisation }: { copy: CrewJoinCopy; organisation: JoinOrganisation }) {
  const headingRef = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    headingRef.current?.focus();
  }, []);
  return (
    <div role="status" className="mt-6 rounded-xl border border-success/25 bg-success/5 px-4 py-5 text-center sm:px-5">
      <span aria-hidden className="mx-auto grid size-12 place-items-center rounded-full bg-success text-white [&_svg]:size-6">
        <Check strokeWidth={2.5} />
      </span>
      <h2 ref={headingRef} tabIndex={-1} className="type-section mt-3 text-foreground outline-none">
        {copy.title}
      </h2>
      <p className="mx-auto mt-1.5 max-w-sm text-sm leading-6 text-text-secondary">{copy.body}</p>
      <div className="mt-5 grid gap-2">
        <Button asChild size="lg" className="w-full">
          <Link href="/passport">Complete your passport</Link>
        </Button>
        <Button asChild variant="outline" className="h-auto min-h-11 w-full whitespace-normal py-2.5 sm:h-auto sm:min-h-10">
          <Link href={organisation.href}>View {organisation.name}</Link>
        </Button>
      </div>
    </div>
  );
}

export function JoinInviteForm({
  token,
  organisation,
  viewer,
  years,
}: {
  token: string;
  organisation: JoinOrganisation;
  viewer: JoinViewer;
  /** Start years, newest first, computed on the server. */
  years: number[];
}) {
  const router = useRouter();
  const ids = useId();
  const [month, setMonth] = useState("");
  const [year, setYear] = useState("");
  const [showOnPage, setShowOnPage] = useState(true);
  const [makeCurrent, setMakeCurrent] = useState(!viewer.currentWorkplace);
  const [busy, setBusy] = useState<"join" | "sign-out" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [joined, setJoined] = useState<CrewJoinCopy | null>(null);

  if (joined) return <JoinedPanel copy={joined} organisation={organisation} />;

  if (!viewer.named) {
    return (
      <div className="mt-6 rounded-xl border border-border bg-surface-muted/60 p-4">
        <p className="type-card text-foreground">Add your name first</p>
        <p className="mt-1 text-sm leading-6 text-text-secondary">
          {organisation.name} sees the name on your passport. Add it, and we bring you back here to join.
        </p>
        <Button asChild size="lg" className="mt-4 w-full">
          <Link href={`/onboarding?next=${encodeURIComponent(crewJoinPath(token))}`}>
            <UserRoundPen aria-hidden />
            Add your name
          </Link>
        </Button>
      </div>
    );
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    if (Boolean(month) !== Boolean(year)) {
      setError("Choose both the month and the year you started, or leave both as Not sure.");
      return;
    }
    const startMonth = month && year ? `${year}-${month}` : undefined;
    if (startMonth && isFutureMonth(startMonth)) {
      setError("The start month cannot be in the future.");
      return;
    }
    setError(null);
    setBusy("join");
    try {
      const result = await acceptCrewInvite({ token, startMonth, showOnPage, makeCurrent });
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setJoined(crewJoinCopy(result.status, { organisationName: result.organisationName, canConfirm: result.canConfirm }));
    } catch {
      setError("That did not go through. Check your connection and try again.");
    } finally {
      setBusy(null);
    }
  }

  async function signOutHere() {
    if (busy) return;
    setError(null);
    setBusy("sign-out");
    try {
      const result = await signOut();
      if (!result.ok) {
        setError(result.error);
        return;
      }
      router.refresh();
    } catch {
      setError("Could not sign you out. Try again.");
    } finally {
      setBusy(null);
    }
  }

  const disabled = busy !== null;
  const monthId = `${ids}-month`;
  const yearId = `${ids}-year`;
  const errorId = `${ids}-error`;

  return (
    <form onSubmit={(event) => void submit(event)} className="mt-6 space-y-5 border-t border-border pt-5" noValidate>
      <div className="flex items-center gap-3 rounded-xl border border-border bg-white px-3 py-2.5 shadow-[var(--shadow-xs)]">
        <InitialsAvatar initials={viewer.initials} hue={viewer.hue} size={40} src={viewer.avatarPath} />
        <div className="min-w-0 flex-1">
          <p className="text-xs text-muted-foreground">Joining as</p>
          <p className="truncate text-sm font-semibold text-foreground">
            {viewer.name}
            {viewer.handleLabel ? <span className="font-normal text-muted-foreground"> · {viewer.handleLabel}</span> : null}
          </p>
        </div>
        <Button
          type="button"
          variant="ghost"
          className="h-11 shrink-0 px-3 text-xs sm:h-9"
          disabled={disabled}
          aria-busy={busy === "sign-out"}
          onClick={() => void signOutHere()}
        >
          <span className="sr-only">Not you? </span>
          {busy === "sign-out" ? "Signing out…" : "Sign out"}
        </Button>
      </div>

      <fieldset aria-describedby={`${ids}-start-hint`}>
        <legend className="text-sm font-medium text-foreground">
          When did you start? <span className="font-normal text-muted-foreground">Optional</span>
        </legend>
        <div className="mt-2 grid grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)] gap-2">
          <div>
            <label htmlFor={monthId} className="sr-only">
              Start month
            </label>
            <select
              id={monthId}
              className={SELECT}
              value={month}
              disabled={disabled}
              onChange={(event) => setMonth(event.target.value)}
            >
              <option value="">Month: not sure</option>
              {MONTH_CHOICES.map((choice) => (
                <option key={choice.value} value={choice.value}>
                  {choice.label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor={yearId} className="sr-only">
              Start year
            </label>
            <select
              id={yearId}
              className={SELECT}
              value={year}
              disabled={disabled}
              onChange={(event) => setYear(event.target.value)}
            >
              <option value="">Year: not sure</option>
              {years.map((choice) => (
                <option key={choice} value={String(choice)}>
                  {choice}
                </option>
              ))}
            </select>
          </div>
        </div>
        <p id={`${ids}-start-hint`} className="mt-1.5 text-xs leading-5 text-muted-foreground">
          The start date of this role on your passport. You can change it later.
        </p>
      </fieldset>

      <div className="space-y-1">
        <CheckRow
          id={`${ids}-show`}
          checked={showOnPage}
          onChange={setShowOnPage}
          disabled={disabled}
          label={`Show me on ${organisation.possessive} team page`}
          hint={
            showOnPage
              ? "Anyone can see you on the team page. You can hide it later in Settings."
              : "Only you and the team's owners and admins will see that you're on the team."
          }
        />
        <CheckRow
          id={`${ids}-current`}
          checked={makeCurrent}
          onChange={setMakeCurrent}
          disabled={disabled}
          label="Make it my current workplace"
          hint={
            viewer.currentWorkplace
              ? `Now: ${viewer.currentWorkplace}. Tick this to show ${organisation.name} instead.`
              : "Your passport shows it as where you work now."
          }
        />
      </div>

      {error ? (
        <p id={errorId} role="alert" className="rounded-lg border border-destructive/20 bg-destructive/5 px-3 py-2.5 text-sm leading-6 text-destructive">
          {error}
        </p>
      ) : null}

      <Button
        type="submit"
        size="lg"
        className="h-auto min-h-12 w-full whitespace-normal py-3 leading-5 sm:h-auto sm:min-h-11"
        disabled={disabled}
        aria-busy={busy === "join"}
        aria-describedby={error ? errorId : undefined}
      >
        {busy === "join" ? "Joining…" : `Join ${organisation.name}`}
      </Button>
    </form>
  );
}
