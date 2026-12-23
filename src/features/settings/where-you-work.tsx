"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useId, useState, type FormEvent } from "react";
import { BadgeCheck, Plus } from "lucide-react";
import { OrgMonogram } from "@/components/identity/visuals";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ConfirmAction } from "@/components/ui/confirm-dialog";
import { fieldBase, Input } from "@/components/ui/input";
import { addRoleAtOrganisation, leaveOrganisation, setMembershipVisibility } from "@/lib/actions/organisation";
import { MONTH_CHOICES, isFutureMonth, possessive } from "@/lib/domain/crew-invites";
import { cn } from "@/lib/utils";

/**
 * Settings, "Where you work": the teams you are on, whether you show on each
 * team page, your role there on your passport, and leaving. Only your own
 * memberships and roles; every label arrives ready-made from the server.
 */

export type WorkplaceView = {
  organisationId: string;
  name: string;
  /** The organisation's public page. */
  href: string;
  logoPath: string | null;
  /** "Contractor · Pune" */
  meta: string | null;
  /** "Member", "Admin" … */
  accessLabel: string;
  /** "Employee", "Contract professional" … */
  kindLabel: string | null;
  isPublic: boolean;
  isCurrent: boolean;
  isDemo: boolean;
  /** Owners and admins with crew invites on. */
  teamHref: string | null;
  /** Owners, admins and recruiters. */
  editHref: string | null;
  /** The open role there on your passport, if any. */
  role: { title: string; startLabel: string | null; confirmedLabel: string | null } | null;
};

const SELECT = cn(fieldBase, "h-11 px-3 text-base sm:h-10 sm:text-sm");

function VisibilityToggle({ workplace }: { workplace: WorkplaceView }) {
  const router = useRouter();
  const id = useId();
  const [shown, setShown] = useState(workplace.isPublic);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function change(next: boolean) {
    setShown(next);
    setBusy(true);
    setError(null);
    try {
      const result = await setMembershipVisibility({
        organisationId: workplace.organisationId,
        visibility: next ? "public" : "private",
      });
      if (!result.ok) {
        setShown(!next);
        setError(result.error);
        return;
      }
      router.refresh();
    } catch {
      setShown(!next);
      setError("That change did not save. Try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mt-2">
      <div className="flex items-start gap-3">
        <input
          id={id}
          type="checkbox"
          className="mt-3 size-5 shrink-0 accent-brand sm:mt-2.5 sm:size-4"
          checked={shown}
          disabled={busy}
          aria-describedby={`${id}-hint`}
          onChange={(event) => void change(event.target.checked)}
        />
        <div className="min-w-0">
          <label htmlFor={id} className="flex min-h-11 cursor-pointer items-center text-sm text-foreground sm:min-h-9">
            Show me on {possessive(workplace.name)} page
          </label>
          <p id={`${id}-hint`} className="-mt-1.5 text-xs leading-5 text-muted-foreground sm:-mt-1">
            {shown ? "Anyone can see you there." : "Hidden. Only you and its owners and admins see that you're on the team."}
          </p>
        </div>
      </div>
      {error ? (
        <p role="alert" className="mt-1 text-sm text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  );
}

/** "Add your role to your passport": title and an optional start month. Self declared. */
function AddRoleForm({ workplace, years }: { workplace: WorkplaceView; years: number[] }) {
  const router = useRouter();
  const ids = useId();
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [month, setMonth] = useState("");
  const [year, setYear] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) {
    return (
      <div className="mt-3 rounded-lg border border-dashed border-border-strong bg-surface-muted/40 px-3 py-2.5">
        <p className="text-sm text-text-secondary">Your role at {workplace.name} is not on your passport yet.</p>
        <Button type="button" variant="soft" size="touch" className="mt-2" onClick={() => setOpen(true)}>
          <Plus aria-hidden />
          Add your role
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
    setBusy(true);
    setError(null);
    try {
      const result = await addRoleAtOrganisation({ organisationId: workplace.organisationId, title, startMonth });
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setOpen(false);
      router.refresh();
    } catch {
      setError("That did not save. Try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={(event) => void submit(event)} className="mt-3 space-y-3 rounded-lg border border-border bg-surface-muted/40 p-3" noValidate>
      <div>
        <label htmlFor={`${ids}-title`} className="mb-1.5 block text-sm font-medium text-foreground">
          Your role at {workplace.name}
        </label>
        <Input
          id={`${ids}-title`}
          value={title}
          maxLength={120}
          autoComplete="organization-title"
          disabled={busy}
          onChange={(event) => setTitle(event.target.value)}
          placeholder="Site supervisor"
          className="h-11 text-base sm:h-10 sm:text-sm"
        />
      </div>
      <fieldset>
        <legend className="mb-1.5 text-sm font-medium text-foreground">
          Started <span className="font-normal text-muted-foreground">Optional</span>
        </legend>
        <div className="grid grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)] gap-2">
          <label htmlFor={`${ids}-month`} className="sr-only">
            Start month
          </label>
          <select id={`${ids}-month`} className={SELECT} value={month} disabled={busy} onChange={(event) => setMonth(event.target.value)}>
            <option value="">Month: not sure</option>
            {MONTH_CHOICES.map((choice) => (
              <option key={choice.value} value={choice.value}>
                {choice.label}
              </option>
            ))}
          </select>
          <label htmlFor={`${ids}-year`} className="sr-only">
            Start year
          </label>
          <select id={`${ids}-year`} className={SELECT} value={year} disabled={busy} onChange={(event) => setYear(event.target.value)}>
            <option value="">Year: not sure</option>
            {years.map((choice) => (
              <option key={choice} value={String(choice)}>
                {choice}
              </option>
            ))}
          </select>
        </div>
      </fieldset>
      <p className="text-xs leading-5 text-muted-foreground">
        It shows as self declared. Only {workplace.name} can confirm it.
      </p>
      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : null}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" size="touch" disabled={busy} aria-busy={busy}>
          {busy ? "Adding…" : "Add to passport"}
        </Button>
        <Button type="button" variant="ghost" size="touch" disabled={busy} onClick={() => setOpen(false)}>
          Cancel
        </Button>
      </div>
    </form>
  );
}

export function WhereYouWork({
  workplaces,
  years,
  rolesEndOnLeave,
}: {
  /** Null when the read failed: a quiet notice, never "no teams". */
  workplaces: WorkplaceView[] | null;
  /** Start years for the add-role form, computed on the server. */
  years: number[];
  /** Leaving ends your open role there (the crew migration is applied). */
  rolesEndOnLeave: boolean;
}) {
  if (workplaces === null) {
    return (
      <p role="status" className="rounded-lg border border-border bg-surface-muted/60 px-3 py-2.5 text-sm text-text-secondary">
        Your teams couldn&apos;t be loaded right now. Refresh the page to try again.
      </p>
    );
  }
  if (workplaces.length === 0) {
    return (
      <p className="text-sm leading-6 text-muted-foreground">
        You&apos;re not on a team yet. When a company invites you and you join, it shows here.
      </p>
    );
  }
  return (
    <ul className="space-y-3">
      {workplaces.map((workplace) => (
        <li key={workplace.organisationId} className="rounded-xl border border-border bg-white p-3.5 sm:p-4">
          <div className="flex items-start gap-3">
            <OrgMonogram name={workplace.name} src={workplace.logoPath} size={40} className="rounded-lg border border-border" />
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <Link
                  href={workplace.href}
                  className="text-sm font-semibold break-words text-foreground underline-offset-4 hover:underline focus-visible:underline focus-visible:outline-none"
                >
                  {workplace.name}
                </Link>
                {workplace.isCurrent ? <Badge variant="brand">Current workplace</Badge> : null}
                {workplace.isDemo ? <Badge variant="demo">Demo</Badge> : null}
              </div>
              <p className="mt-0.5 text-xs leading-5 text-muted-foreground">
                {[workplace.accessLabel, workplace.kindLabel, workplace.meta].filter(Boolean).join(" · ")}
              </p>
            </div>
          </div>

          {workplace.role ? (
            <div className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1.5 text-sm">
              <span className="font-medium break-words text-foreground">{workplace.role.title}</span>
              {workplace.role.startLabel ? <span className="text-muted-foreground">Since {workplace.role.startLabel}</span> : null}
              {workplace.role.confirmedLabel ? (
                <Badge variant="verified">
                  <BadgeCheck aria-hidden />
                  {workplace.role.confirmedLabel}
                </Badge>
              ) : (
                <Badge variant="neutral">Self declared</Badge>
              )}
            </div>
          ) : (
            <AddRoleForm workplace={workplace} years={years} />
          )}

          <VisibilityToggle workplace={workplace} />

          <div className="mt-2 flex flex-wrap items-center gap-1.5 border-t border-border pt-2.5">
            {workplace.teamHref ? (
              <Button asChild variant="outline" size="touch">
                <Link href={workplace.teamHref}>Team & invites</Link>
              </Button>
            ) : null}
            {workplace.editHref ? (
              <Button asChild variant="ghost" size="touch">
                <Link href={workplace.editHref}>Edit organisation</Link>
              </Button>
            ) : null}
            {/* Leave sits apart at the row's right end: beside the others, or alone on the next line when they wrap on phones. */}
            <ConfirmAction
              title={`Leave ${workplace.name}?`}
              body={
                rolesEndOnLeave
                  ? `You leave its team and lose access to its tools. Your open role there is ended on your passport today and stays in your history.`
                  : `You leave its team and lose access to its tools. Your passport roles stay as they are; you can edit them in your passport.`
              }
              confirmLabel="Leave"
              pendingLabel="Leaving…"
              destructive
              successToast={`You left ${workplace.name}`}
              refreshOnSuccess
              onConfirm={async () => {
                const result = await leaveOrganisation({ organisationId: workplace.organisationId });
                return result.ok ? null : result.error;
              }}
            >
              <Button type="button" variant="ghost" size="touch" className="ml-auto text-text-secondary">
                Leave
              </Button>
            </ConfirmAction>
          </div>
        </li>
      ))}
    </ul>
  );
}
