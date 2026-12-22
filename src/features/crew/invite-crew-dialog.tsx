"use client";

import { useRouter } from "next/navigation";
import { useId, useState, type FormEvent, type ReactNode } from "react";
import { Link2, UserPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { fieldBase, Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { OrganisationInviteForm } from "@/features/company/org-forms";
import { InviteShareStep } from "@/features/crew/invite-share-step";
import { createCrewInvite } from "@/lib/actions/crew-invites";
import {
  CREW_GROUP_SIZES,
  CREW_LABEL_MAX,
  CREW_MEMBER_KINDS,
  CREW_ROLE_MAX,
  CREW_VALID_DAYS,
  PERSON_INVITE_DAYS,
  crewInviteSchema,
  memberKindLabel,
  type CrewMemberKind,
} from "@/lib/domain/crew-invites";
import type { OrgRole } from "@/lib/domain/org-permissions";
import { cn } from "@/lib/utils";

/**
 * "Invite crew": one person (a single-use link for WhatsApp), a crew link
 * (a group link and QR code for the site), or someone already on IDENTITI by
 * handle (the existing invitation, which can also give admin or recruiter
 * access). The link is shown once, right after it is made.
 */

export type InviteMode = "person" | "crew";

/** Starting values, for "New link like this". Plain data from the server. */
export type InvitePreset = {
  mode: InviteMode;
  roleTitle: string;
  memberKind: string;
  maxUses?: number;
  validDays?: number;
};

type Made = {
  token: string;
  expiresAt: string;
  maxUses: number;
  mode: InviteMode;
  roleTitle: string;
  name: string | null;
  phone: string | null;
};

const CONTROL = "h-11 text-base sm:h-10 sm:text-sm";
const SELECT = cn(fieldBase, "h-11 px-3 text-base sm:h-10 sm:text-sm");

/** Common site roles, offered as suggestions; any role can be typed. */
const ROLE_SUGGESTIONS = [
  "Site supervisor",
  "Site engineer",
  "Electrician",
  "Plumber",
  "Carpenter",
  "Mason",
  "Painter",
  "Welder",
  "Fabricator",
  "Tile fitter",
  "False ceiling fitter",
  "Helper",
  "Project manager",
  "Interior designer",
];

function isMemberKind(value: string): value is CrewMemberKind {
  return (CREW_MEMBER_KINDS as readonly string[]).includes(value);
}

function nearest(options: readonly number[], value: number | undefined, fallback: number) {
  if (value === undefined || !Number.isFinite(value)) return fallback;
  return options.reduce((best, option) => (Math.abs(option - value) < Math.abs(best - value) ? option : best), options[0]);
}

function FieldLabel({ htmlFor, children, optional }: { htmlFor: string; children: ReactNode; optional?: boolean }) {
  return (
    <label htmlFor={htmlFor} className="mb-1.5 block text-sm font-medium text-foreground">
      {children}
      {optional ? <span className="ml-1.5 text-xs font-normal text-muted-foreground">Optional</span> : null}
    </label>
  );
}

function ChoiceChips({
  legend,
  name,
  options,
  value,
  onChange,
  format,
  disabled,
}: {
  legend: string;
  name: string;
  options: readonly number[];
  value: number;
  onChange: (value: number) => void;
  format: (value: number) => string;
  disabled: boolean;
}) {
  return (
    <fieldset>
      <legend className="mb-1.5 text-sm font-medium text-foreground">{legend}</legend>
      <div className="grid grid-cols-4 gap-1.5">
        {options.map((option) => (
          <label
            key={option}
            className={cn(
              "flex min-h-11 cursor-pointer items-center justify-center rounded-lg border px-2 text-sm font-medium tabular-nums transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring sm:min-h-10",
              value === option
                ? "border-brand/40 bg-secondary text-brand"
                : "border-border bg-white text-text-secondary hover:border-border-strong",
              disabled && "cursor-not-allowed opacity-60",
            )}
          >
            <input
              type="radio"
              name={name}
              value={option}
              checked={value === option}
              disabled={disabled}
              onChange={() => onChange(option)}
              className="sr-only"
            />
            {format(option)}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

/** The person and crew forms share these fields. */
function InviteForm({
  mode,
  organisationId,
  organisationName,
  preset,
  onMade,
}: {
  mode: InviteMode;
  organisationId: string;
  organisationName: string;
  preset?: InvitePreset;
  onMade: (made: Made) => void;
}) {
  const ids = useId();
  const fromPreset = preset?.mode === mode ? preset : undefined;
  const [roleTitle, setRoleTitle] = useState(fromPreset?.roleTitle ?? "");
  const [memberKind, setMemberKind] = useState<CrewMemberKind>(
    fromPreset && isMemberKind(fromPreset.memberKind) ? fromPreset.memberKind : "employee",
  );
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [note, setNote] = useState("");
  const [maxUses, setMaxUses] = useState(nearest(CREW_GROUP_SIZES, fromPreset?.maxUses, 10));
  const [validDays, setValidDays] = useState(nearest(CREW_VALID_DAYS, fromPreset?.validDays, 7));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const input = {
      organisationId,
      mode,
      roleTitle,
      memberKind,
      label: mode === "person" ? name : note,
      maxUses: mode === "crew" ? maxUses : 1,
      validDays: mode === "crew" ? validDays : PERSON_INVITE_DAYS,
    };
    const checked = crewInviteSchema.safeParse(input);
    if (!checked.success) {
      setError(checked.error.issues[0]?.message ?? "Check the invite details and try again.");
      return;
    }
    setError(null);
    setBusy(true);
    try {
      const result = await createCrewInvite(input);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      onMade({
        token: result.token,
        expiresAt: result.expiresAt,
        maxUses: result.maxUses,
        mode,
        roleTitle: checked.data.roleTitle,
        name: mode === "person" ? name.trim() || null : null,
        phone: mode === "person" ? phone.trim() || null : null,
      });
    } catch {
      setError("That did not go through. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  }

  const roleId = `${ids}-role`;
  const listId = `${ids}-roles`;
  const kindId = `${ids}-kind`;
  const errorId = `${ids}-error`;

  return (
    <form onSubmit={(event) => void submit(event)} className="space-y-4" noValidate>
      {mode === "person" ? (
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <FieldLabel htmlFor={`${ids}-name`} optional>
              Their name
            </FieldLabel>
            <Input
              id={`${ids}-name`}
              value={name}
              maxLength={CREW_LABEL_MAX}
              autoComplete="off"
              disabled={busy}
              onChange={(event) => setName(event.target.value)}
              placeholder="Ravi Kumar"
              className={CONTROL}
              aria-describedby={`${ids}-name-hint`}
            />
            <p id={`${ids}-name-hint`} className="mt-1.5 text-xs leading-5 text-muted-foreground">
              Greets them in the message. Only your team&apos;s owners and admins see it here.
            </p>
          </div>
          <div>
            <FieldLabel htmlFor={`${ids}-phone`} optional>
              Their WhatsApp number
            </FieldLabel>
            <Input
              id={`${ids}-phone`}
              value={phone}
              type="tel"
              inputMode="tel"
              autoComplete="off"
              maxLength={20}
              disabled={busy}
              onChange={(event) => setPhone(event.target.value)}
              placeholder="98765 43210"
              className={CONTROL}
              aria-describedby={`${ids}-phone-hint`}
            />
            <p id={`${ids}-phone-hint`} className="mt-1.5 text-xs leading-5 text-muted-foreground">
              Opens a chat with them. It stays on this device and is never saved.
            </p>
          </div>
        </div>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <FieldLabel htmlFor={roleId}>Role</FieldLabel>
          <Input
            id={roleId}
            value={roleTitle}
            list={listId}
            maxLength={CREW_ROLE_MAX}
            required
            autoComplete="off"
            disabled={busy}
            onChange={(event) => setRoleTitle(event.target.value)}
            placeholder="Site supervisor"
            className={CONTROL}
            aria-invalid={error !== null && roleTitle.trim().length < 2 ? true : undefined}
          />
          <datalist id={listId}>
            {ROLE_SUGGESTIONS.map((role) => (
              <option key={role} value={role} />
            ))}
          </datalist>
        </div>
        <div>
          <FieldLabel htmlFor={kindId}>How they work with you</FieldLabel>
          <select
            id={kindId}
            className={SELECT}
            value={memberKind}
            disabled={busy}
            onChange={(event) => {
              const next = event.target.value;
              if (isMemberKind(next)) setMemberKind(next);
            }}
          >
            {CREW_MEMBER_KINDS.map((kind) => (
              <option key={kind} value={kind}>
                {memberKindLabel(kind)}
              </option>
            ))}
          </select>
        </div>
      </div>

      {mode === "crew" ? (
        <>
          <div className="grid gap-4 sm:grid-cols-2">
            <ChoiceChips
              legend="How many people"
              name={`${ids}-size`}
              options={CREW_GROUP_SIZES}
              value={maxUses}
              onChange={setMaxUses}
              format={(value) => `Up to ${value}`}
              disabled={busy}
            />
            <ChoiceChips
              legend="Link works for"
              name={`${ids}-days`}
              options={CREW_VALID_DAYS}
              value={validDays}
              onChange={setValidDays}
              format={(value) => (value === 1 ? "1 day" : `${value} days`)}
              disabled={busy}
            />
          </div>
          <div>
            <FieldLabel htmlFor={`${ids}-note`} optional>
              Note for your team
            </FieldLabel>
            <Input
              id={`${ids}-note`}
              value={note}
              maxLength={CREW_LABEL_MAX}
              autoComplete="off"
              disabled={busy}
              onChange={(event) => setNote(event.target.value)}
              placeholder="Whitefield site, December crew"
              className={CONTROL}
            />
          </div>
        </>
      ) : (
        <p className="text-xs leading-5 text-muted-foreground">
          The link works once, for {PERSON_INVITE_DAYS} days. They join {organisationName} as a member; you can change their access later.
        </p>
      )}

      {error ? (
        <p id={errorId} role="alert" className="rounded-lg border border-destructive/20 bg-destructive/5 px-3 py-2.5 text-sm leading-6 text-destructive">
          {error}
        </p>
      ) : null}

      <Button
        type="submit"
        size="lg"
        className="w-full sm:w-auto"
        disabled={busy}
        aria-busy={busy}
        aria-describedby={error ? errorId : undefined}
      >
        <Link2 aria-hidden />
        {busy ? "Making the link…" : mode === "crew" ? "Make crew link" : "Make invite link"}
      </Button>
    </form>
  );
}

export function InviteCrewDialog({
  organisationId,
  organisationName,
  viewerRole,
  preset,
  trigger = "primary",
  triggerClassName,
}: {
  organisationId: string;
  organisationName: string;
  viewerRole: OrgRole;
  preset?: InvitePreset;
  /** "primary": the page's Invite crew button. "row": a quiet "New link like this". */
  trigger?: "primary" | "row";
  triggerClassName?: string;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<string>(preset?.mode ?? "person");
  const [made, setMade] = useState<Made | null>(null);
  const [formKey, setFormKey] = useState(0);

  function reset() {
    setMade(null);
    setFormKey((key) => key + 1);
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) {
          reset();
          setTab(preset?.mode ?? "person");
        }
      }}
    >
      <DialogTrigger asChild>
        {trigger === "row" ? (
          <Button type="button" variant="ghost" size="touch" className={triggerClassName}>
            New link like this
          </Button>
        ) : (
          <Button type="button" size="touch" className={triggerClassName}>
            <UserPlus aria-hidden />
            Invite crew
          </Button>
        )}
      </DialogTrigger>
      <DialogContent className="w-[min(600px,calc(100%-1.5rem))]">
        <DialogHeader>
          <DialogTitle>{made ? "Share the invite" : `Invite to ${organisationName}`}</DialogTitle>
          {made ? null : (
            <DialogDescription>
              They join with their WhatsApp sign-in and the role goes on their passport as self declared until you confirm it.
            </DialogDescription>
          )}
        </DialogHeader>

        {made ? (
          <div className="mt-4">
            <InviteShareStep
              token={made.token}
              expiresAt={made.expiresAt}
              maxUses={made.maxUses}
              mode={made.mode}
              organisationName={organisationName}
              roleTitle={made.roleTitle}
              recipientName={made.name}
              phone={made.phone}
              onAnother={reset}
              onDone={() => {
                setOpen(false);
                reset();
              }}
            />
          </div>
        ) : (
          <Tabs value={tab} onValueChange={setTab} className="mt-3">
            <TabsList aria-label="How to invite">
              <TabsTrigger value="person">One person</TabsTrigger>
              <TabsTrigger value="crew">Crew link</TabsTrigger>
              <TabsTrigger value="member">On IDENTITI</TabsTrigger>
            </TabsList>
            <TabsContent value="person">
              <InviteForm
                key={`person-${formKey}`}
                mode="person"
                organisationId={organisationId}
                organisationName={organisationName}
                preset={preset}
                onMade={(value) => {
                  setMade(value);
                  router.refresh();
                }}
              />
            </TabsContent>
            <TabsContent value="crew">
              <InviteForm
                key={`crew-${formKey}`}
                mode="crew"
                organisationId={organisationId}
                organisationName={organisationName}
                preset={preset}
                onMade={(value) => {
                  setMade(value);
                  router.refresh();
                }}
              />
            </TabsContent>
            <TabsContent value="member" className="[&>div]:border-0 [&>div]:p-0 [&>div]:shadow-none">
              <p className="mb-3 text-sm leading-6 text-text-secondary">
                Already on IDENTITI? Invite them by their handle. This is also how you give someone admin or recruiter access.
                Pending invitations show on this page.
              </p>
              <OrganisationInviteForm organisationId={organisationId} viewerRole={viewerRole} />
            </TabsContent>
          </Tabs>
        )}
      </DialogContent>
    </Dialog>
  );
}
