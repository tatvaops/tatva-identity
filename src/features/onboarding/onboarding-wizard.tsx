"use client";

import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Check, ChevronDown, UsersRound } from "lucide-react";
import { useFeature } from "@/components/providers/feature-flags-provider";
import { cn } from "@/lib/utils";
import { Input } from "@/components/ui/input";
import {
  addEvidenceItem,
  addExperience,
  addOptedInProject,
  addProfileService,
  addSkill,
  completeOnboarding,
  saveOnboardingProgress,
  skipRemainingOnboarding,
  updateAvailability,
} from "@/lib/actions/profile";
import { uploadPublicMedia } from "@/lib/media/client-upload";
import {
  defaultHandleFromName,
  normalizeHandle,
  ONBOARDING_STEPS,
  personPublicHref,
  type OnboardingAccountKind,
} from "@/lib/domain/onboarding";
import { sanitizeHandleInput } from "@/lib/domain/settings-ui-handle";
import { previewChecklist, previewProgress } from "@/lib/domain/onboarding-ui-preview";
import type { OnboardingDraftFields } from "@/lib/domain/onboarding-ui-draft";
import { usePublicHost } from "@/features/settings/public-host";
import { PassportPreviewCard, type PassportPreviewData } from "@/features/onboarding/passport-preview-card";
import { DraftResumeBanner, DraftSavedNote, useOnboardingDraft } from "@/features/onboarding/onboarding-draft";
import { PROFESSIONAL_TITLES } from "@/lib/domain/professional-titles";
import { availabilityLabel } from "@/lib/domain/availability";
import type { AvailabilityStatus, OccupationMode, ProfessionalTitle, PublicProfile } from "@/lib/types/identity";
import type { ActionResult } from "@/lib/actions/shared";

const OCCUPATIONS: { value: OccupationMode; label: string; hint: string }[] = [
  {
    value: "white_collar",
    label: "Professional",
    hint: "Architecture, design, engineering, project management",
  },
  {
    value: "freelancer",
    label: "Independent professional",
    hint: "Consulting, design or specialist services",
  },
  {
    value: "blue_collar",
    label: "Skilled trade / gig worker",
    hint: "Site, fabrication, finishing and allied trades",
  },
  {
    value: "contractor",
    label: "Contractor",
    hint: "Crew, contracting or specialist execution",
  },
];

const AVAILABILITY: { value: AvailabilityStatus; label: string }[] = [
  { value: "open_to_opportunities", label: "Open to opportunities" },
  { value: "open_to_jobs", label: "Open to jobs" },
  { value: "open_to_gigs", label: "Open to gigs" },
  { value: "available_immediately", label: "Available immediately" },
  { value: "not_looking", label: "Not looking right now" },
];

const STEP_COPY: Record<string, { title: string; body: string }> = {
  identity: {
    title: "What is your name?",
    body: "Name is required. Everything else can be skipped and added later.",
  },
  type: {
    title: "Who is this passport for?",
    body: "Choose the kind of identity you are setting up.",
  },
  presence: {
    title: "How should people find you?",
    body: "Handle, headline, and location help clients and employers recognise you.",
  },
  craft: {
    title: "What do you do?",
    body: "Title, specialisation, and a first skill decide where you appear in search.",
  },
  proof: {
    title: "Add first proof of your work",
    body: "A photo, role, and project stay claimed until confirmed.",
  },
  availability: {
    title: "What are you available for?",
    body: "Change this any time from your passport.",
  },
  publish: {
    title: "Review and publish",
    body: "Check what appears on your passport. You can keep editing after.",
  },
};

const CONTROL = "h-11 sm:h-10";
const SELECT_CLASS =
  "h-11 w-full rounded-md border border-input bg-white px-3 text-sm text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring sm:h-10";
const CHOICE =
  "flex min-h-14 cursor-pointer items-start gap-3 rounded-lg border border-border bg-white p-3.5 transition-colors hover:border-border-strong has-[:checked]:border-brand has-[:checked]:bg-secondary/50 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring";
const RADIO = "mt-0.5 size-4 shrink-0 accent-brand";

function FieldLabel({
  htmlFor,
  children,
  optional = false,
}: {
  htmlFor: string;
  children: React.ReactNode;
  optional?: boolean;
}) {
  return (
    <label htmlFor={htmlFor} className="flex items-baseline justify-between gap-2 text-sm font-medium text-foreground">
      <span>{children}</span>
      {optional ? <span className="text-xs font-normal text-muted-foreground">Optional</span> : null}
    </label>
  );
}

function Hint({ id, children }: { id?: string; children: React.ReactNode }) {
  return (
    <p id={id} className="mt-1.5 text-xs leading-5 text-muted-foreground">
      {children}
    </p>
  );
}

const TITLE_IDS = new Set<string>(PROFESSIONAL_TITLES.map((title) => title.id));

function fieldsFromProfile(profile: PublicProfile): OnboardingDraftFields {
  return {
    fullName: profile.fullName === "New professional" ? "" : profile.fullName,
    accountKind: "individual",
    occupationMode: profile.occupationMode,
    professionalTitle: profile.professionalTitle ?? "",
    specialisation: profile.specialisation ?? "",
    handle: profile.handle.startsWith("u-") ? "" : profile.handle,
    headline: profile.headline ?? "",
    skill: "",
    service: "",
    city: profile.city ?? "",
    state: profile.state ?? "",
    languages: profile.languages.join(", "),
    role: "",
    organisation: "",
    isCurrent: true,
    projectName: "",
    evidenceNote: "",
    availability: profile.availabilityStatus === "not_looking" ? "open_to_opportunities" : profile.availabilityStatus,
  };
}

/**
 * Step extras (a skill, a service, a role, a project, a note) already saved from
 * this browser, so going Back and pressing Continue again, or restoring a draft
 * from an earlier visit, never adds them to the passport twice. Kept per
 * profile in localStorage; cleared when onboarding finishes.
 */
const SAVED_EXTRAS_PREFIX = "identiti:onboarding-extras:";
const SAVED_EXTRAS_LIMIT = 50;

function extraKey(kind: string, ...parts: string[]) {
  return `${kind}:${parts.map((part) => part.trim().toLowerCase().replace(/\s+/g, " ")).join("|")}`;
}

function readSavedExtras(profileId: string): Set<string> {
  try {
    const raw = window.localStorage.getItem(`${SAVED_EXTRAS_PREFIX}${profileId}`);
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    return new Set(Array.isArray(parsed) ? parsed.filter((item): item is string => typeof item === "string") : []);
  } catch {
    return new Set();
  }
}

function writeSavedExtras(profileId: string, saved: Set<string>) {
  try {
    window.localStorage.setItem(`${SAVED_EXTRAS_PREFIX}${profileId}`, JSON.stringify([...saved].slice(-SAVED_EXTRAS_LIMIT)));
  } catch {
    // Storage unavailable: the in-memory record still prevents repeats in this visit.
  }
}

function clearSavedExtras(profileId: string) {
  try {
    window.localStorage.removeItem(`${SAVED_EXTRAS_PREFIX}${profileId}`);
  } catch {
    // Ignore unavailable storage.
  }
}

const DUPLICATE_SKILL = "You already listed that skill.";

function SubGroup({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="space-y-3 border-t border-border pt-4 first:border-t-0 first:pt-0">
      <p className="type-micro">{title}</p>
      {children}
    </div>
  );
}

export function OnboardingWizard({
  profile,
  initialStep = 0,
  nextPath = "/feed",
  joinInvite = false,
}: {
  profile: PublicProfile;
  initialStep?: number;
  nextPath?: string;
  /** Came from a team invite link: say so, and "Finish later" goes back to join. */
  joinInvite?: boolean;
}) {
  const router = useRouter();
  const [step, setStep] = useState(initialStep);
  const [error, setError] = useState<string | null>(null);
  const [photoSaved, setPhotoSaved] = useState(Boolean(profile.avatarPath));
  const [localPhotoUrl, setLocalPhotoUrl] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const showPreview = useFeature("settings-onboarding-live-preview");
  const autosave = useFeature("settings-onboarding-draft-autosave");
  const host = usePublicHost();
  const [baseline] = useState(() => fieldsFromProfile(profile));
  const [fields, setFields] = useState<OnboardingDraftFields>(baseline);
  const draft = useOnboardingDraft({
    enabled: autosave,
    profileId: profile.id,
    fields,
    baseline,
  });
  const {
    fullName,
    accountKind,
    occupationMode,
    specialisation,
    handle,
    headline,
    skill,
    service,
    city,
    state,
    languages,
    role,
    organisation,
    isCurrent,
    projectName,
    evidenceNote,
    availability,
  } = fields;
  const professionalTitle = fields.professionalTitle as ProfessionalTitle | "";
  function update<K extends keyof OnboardingDraftFields>(key: K, value: OnboardingDraftFields[K]) {
    setFields((previous) => ({ ...previous, [key]: value }));
  }
  const setFullName = (value: string) => update("fullName", value);
  const setAccountKind = (value: OnboardingAccountKind) => update("accountKind", value);
  const setOccupationMode = (value: OccupationMode) => update("occupationMode", value);
  const setProfessionalTitle = (value: ProfessionalTitle | "") => update("professionalTitle", value);
  const setSpecialisation = (value: string) => update("specialisation", value);
  const setHandle = (value: string) => update("handle", value);
  const setHeadline = (value: string) => update("headline", value);
  const setSkill = (value: string) => update("skill", value);
  const setService = (value: string) => update("service", value);
  const setCity = (value: string) => update("city", value);
  const setState = (value: string) => update("state", value);
  const setLanguages = (value: string) => update("languages", value);
  const setRole = (value: string) => update("role", value);
  const setOrganisation = (value: string) => update("organisation", value);
  const setIsCurrent = (value: boolean) => update("isCurrent", value);
  const setProjectName = (value: string) => update("projectName", value);
  const setEvidenceNote = (value: string) => update("evidenceNote", value);
  const setAvailability = (value: AvailabilityStatus) => update("availability", value);

  // Release the in-browser photo preview when it is replaced or the wizard unmounts.
  useEffect(() => {
    if (!localPhotoUrl) return;
    return () => URL.revokeObjectURL(localPhotoUrl);
  }, [localPhotoUrl]);

  const suggested = useMemo(() => defaultHandleFromName(fullName || "professional"), [fullName]);
  const current = ONBOARDING_STEPS[step] ?? ONBOARDING_STEPS[0];

  function progressPayload(markComplete = false, nextStep = step) {
    const chosenHandle = normalizeHandle(handle);
    return {
      fullName,
      handle: chosenHandle || undefined,
      headline: headline || undefined,
      city: city || undefined,
      state: state || undefined,
      occupationMode,
      languages: languages || undefined,
      specialisation: specialisation || undefined,
      professionalTitle: professionalTitle || undefined,
      availabilityStatus: availability,
      skipHandle: !chosenHandle,
      step: nextStep,
      markComplete,
    };
  }

  async function persist(nextStep: number, markComplete = false) {
    const result = markComplete
      ? await completeOnboarding(progressPayload(true, nextStep))
      : await saveOnboardingProgress(progressPayload(false, nextStep));
    if (!result.ok) {
      setError(result.error);
      return false;
    }
    return true;
  }

  const savedExtras = useRef<Set<string> | null>(null);

  /** Saves one extra unless this browser already saved the same one; a duplicate refusal counts as saved. */
  async function saveExtra(key: string, save: () => Promise<ActionResult>, duplicate?: string) {
    savedExtras.current ??= readSavedExtras(profile.id);
    if (savedExtras.current.has(key)) return true;
    const result = await save();
    if (!result.ok && result.error !== duplicate) {
      setError(result.error);
      return false;
    }
    savedExtras.current.add(key);
    writeSavedExtras(profile.id, savedExtras.current);
    return true;
  }

  function finishDraft() {
    draft.clear();
    savedExtras.current = null;
    clearSavedExtras(profile.id);
  }

  async function saveStepExtras() {
    if (current.id === "craft" && skill.trim().length >= 2) {
      const saved = await saveExtra(extraKey("skill", skill), () => addSkill({ name: skill }), DUPLICATE_SKILL);
      if (!saved) return false;
    }
    if (current.id === "craft" && service.trim().length >= 2) {
      const saved = await saveExtra(extraKey("service", service), () =>
        addProfileService({
          name: service,
          description: "",
          locations: city,
          availabilityLabel: "",
        }),
      );
      if (!saved) return false;
    }
    if (current.id === "proof" && role.trim().length >= 2) {
      const saved = await saveExtra(extraKey("role", role, organisation), () =>
        addExperience({
          title: role,
          organisationName: organisation,
          locationLabel: city,
          startDate: "",
          endDate: "",
          responsibilities: "",
          isCurrent,
        }),
      );
      if (!saved) return false;
    }
    if (current.id === "proof" && projectName.trim().length >= 2) {
      const saved = await saveExtra(extraKey("project", projectName), () =>
        addOptedInProject({
          name: projectName,
          summary: "",
          city,
          roleTitle: role,
        }),
      );
      if (!saved) return false;
    }
    if (current.id === "proof" && evidenceNote.trim().length >= 4) {
      const saved = await saveExtra(extraKey("note", evidenceNote), () =>
        addEvidenceItem({
          claimKind: "portfolio",
          note: evidenceNote,
        }),
      );
      if (!saved) return false;
    }
    if (current.id === "availability") {
      const result = await updateAvailability({
        availabilityStatus: availability,
        occupationMode,
        city,
        preferredRoles: "",
      });
      if (!result.ok) {
        setError(result.error);
        return false;
      }
    }
    return true;
  }

  async function goNext() {
    setError(null);
    if (current.id === "identity" && fullName.trim().length < 2) {
      setError("Add the name clients and employers should see.");
      return;
    }
    const extras = await saveStepExtras();
    if (!extras) return;
    if (current.id === "publish") {
      const saved = await persist(ONBOARDING_STEPS.length - 1, true);
      if (!saved) return;
      finishDraft();
      router.replace(accountKind === "organisation" ? "/companies/new" : nextPath || "/passport");
      router.refresh();
      return;
    }
    const nextStep = Math.min(ONBOARDING_STEPS.length - 1, step + 1);
    const saved = await persist(nextStep, false);
    if (!saved) return;
    setStep(nextStep);
  }

  const headingRef = useRef<HTMLHeadingElement>(null);
  const firstRender = useRef(true);
  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    headingRef.current?.focus();
  }, [step]);
  const copy = STEP_COPY[current.id] ?? { title: current.label, body: "" };
  const total = ONBOARDING_STEPS.length;

  const previewData: PassportPreviewData = {
    ...fields,
    photoSaved,
    profileId: profile.id,
    avatarPath: profile.avatarPath,
    coverPath: profile.coverPath,
    localPhotoUrl,
    suggestedHandle: suggested,
    publicBase: `${host}${personPublicHref("", occupationMode)}`,
    titleLabel: PROFESSIONAL_TITLES.find((title) => title.id === professionalTitle)?.label ?? null,
    availabilityLabel: AVAILABILITY.find((item) => item.value === availability)?.label ?? availabilityLabel(availability),
    kindLabel:
      accountKind === "organisation"
        ? "Organisation passport next"
        : (OCCUPATIONS.find((item) => item.value === occupationMode)?.label ?? "Professional"),
  };
  const previewCount = previewProgress(previewChecklist(previewData));

  return (
    <div className="w-full">
      <div
        className={
          showPreview ? "lg:grid lg:grid-cols-[minmax(0,1fr)_19.5rem] lg:items-start lg:gap-10 xl:gap-14" : undefined
        }
      >
        <div className="min-w-0 space-y-4 sm:space-y-5">
          <header>
            {/* On phones the focus bar right above already shows the logo; the large wordmark returns from sm. */}
            <p className="type-micro hidden text-brand sm:block">Tatva</p>
            <p className="type-display hidden tracking-[0.02em] text-foreground sm:mt-1.5 sm:block sm:text-[2.25rem]">
              IDENTITI
            </p>
            <h1 className="text-base font-semibold tracking-tight text-foreground sm:mt-3 sm:text-xl">
              Set up your professional passport
            </h1>
          </header>

          <div>
            <div className="flex items-baseline justify-between gap-3 text-sm">
              <p className="font-medium text-foreground">
                Step {step + 1} of {total}
                <span className="text-muted-foreground"> · {current.label}</span>
              </p>
              <p className="text-xs text-muted-foreground">{current.required ? "Required" : "Optional step"}</p>
            </div>
            <div
              className="mt-2.5 flex gap-1"
              role="progressbar"
              aria-valuemin={1}
              aria-valuemax={total}
              aria-valuenow={step + 1}
              aria-label={`Onboarding step ${step + 1} of ${total}`}
            >
              {ONBOARDING_STEPS.map((item, index) => (
                <span
                  key={item.id}
                  className={cn(
                    "h-1.5 flex-1 rounded-full transition-colors motion-reduce:transition-none",
                    index < step ? "bg-brand" : index === step ? "bg-brand/60" : "bg-border",
                  )}
                />
              ))}
            </div>
            <ol className="mt-2 hidden grid-cols-7 gap-1 sm:grid" aria-label="Steps">
              {ONBOARDING_STEPS.map((item, index) => (
                <li
                  key={item.id}
                  aria-current={index === step ? "step" : undefined}
                  className={cn(
                    "flex items-center gap-1 truncate text-[11px]",
                    index === step
                      ? "font-semibold text-foreground"
                      : index < step
                        ? "text-text-secondary"
                        : "text-muted-foreground",
                  )}
                >
                  {index < step ? <Check className="size-3 shrink-0 text-brand" aria-hidden /> : null}
                  <span className="truncate">{item.label}</span>
                  {index < step ? <span className="sr-only"> (done)</span> : null}
                </li>
              ))}
            </ol>
          </div>

          {joinInvite ? (
            <div
              role="note"
              className="flex gap-3 rounded-xl border border-brand/15 bg-secondary/70 px-3.5 py-3 text-sm leading-6 text-text-secondary"
            >
              <UsersRound aria-hidden className="mt-0.5 size-4 shrink-0 text-brand" />
              <p>
                <span className="font-medium text-foreground">You&apos;re joining a team.</span> Add your name, then you can
                finish the rest of your passport later and go straight back to join.
              </p>
            </div>
          ) : null}

          {draft.offer ? (
            <DraftResumeBanner
              draft={draft.offer}
              onDiscard={draft.discard}
              onRestore={() => {
                const restored = draft.offer?.fields;
                if (!restored) return;
                setFields({
                  ...restored,
                  professionalTitle: TITLE_IDS.has(restored.professionalTitle) ? restored.professionalTitle : "",
                });
                draft.markRestored();
              }}
            />
          ) : null}

          {showPreview ? (
            <details className="group rounded-lg border border-border bg-white lg:hidden">
              <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 rounded-lg px-3.5 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring [&::-webkit-details-marker]:hidden">
                <span className="font-medium text-foreground">Preview your passport</span>
                <span className="flex items-center gap-2 text-xs tabular-nums text-muted-foreground">
                  {previewCount.done} of {previewCount.total} details
                  <ChevronDown
                    className="size-4 transition-transform duration-200 group-open:rotate-180 motion-reduce:transition-none"
                    aria-hidden
                  />
                </span>
              </summary>
              <div className="px-3 pb-3">
                <PassportPreviewCard data={previewData} />
              </div>
            </details>
          ) : null}

          <div className="rounded-lg border border-border bg-white p-3.5 motion-safe:animate-in motion-safe:fade-in motion-safe:duration-500 sm:p-4">
            <h2 ref={headingRef} tabIndex={-1} className="type-section outline-none">
              {copy.title}
            </h2>
            {copy.body ? <p className="mt-1.5 text-sm leading-6 text-text-secondary">{copy.body}</p> : null}
            <form
              className="mt-3.5 space-y-3.5 sm:mt-5 sm:space-y-4"
              onSubmit={(event) => {
                event.preventDefault();
                start(() => goNext());
              }}
            >
              {current.id === "identity" ? (
                <div>
                  <FieldLabel htmlFor="onboarding-name">Your name</FieldLabel>
                  <Input
                    id="onboarding-name"
                    value={fullName}
                    onChange={(event) => setFullName(event.target.value)}
                    autoComplete="name"
                    aria-invalid={Boolean(error)}
                    aria-describedby={error ? "onboarding-error" : "onboarding-name-hint"}
                    className={cn(CONTROL, "mt-1.5 text-base sm:text-sm")}
                  />
                  <Hint id="onboarding-name-hint">This is the name clients and employers will see.</Hint>
                </div>
              ) : null}
              {current.id === "type" ? (
                <div className="space-y-5">
                  <fieldset className="space-y-2">
                    <legend className="mb-2 text-sm font-medium text-foreground">
                      Are you setting up a person or an organisation?
                    </legend>
                    {(
                      [
                        ["individual", "Individual professional", "A personal passport for work you deliver."],
                        ["organisation", "Organisation", "A company, brand, contractor or supplier identity."],
                      ] as const
                    ).map(([value, label, hint]) => (
                      <label key={value} className={CHOICE}>
                        <input
                          type="radio"
                          name="accountKind"
                          className={RADIO}
                          checked={accountKind === value}
                          onChange={() => setAccountKind(value)}
                        />
                        <span>
                          <span className="block text-sm font-semibold text-foreground">{label}</span>
                          <span className="mt-0.5 block text-xs leading-5 text-muted-foreground">{hint}</span>
                        </span>
                      </label>
                    ))}
                  </fieldset>
                  {accountKind === "individual" ? (
                    <fieldset className="space-y-2 border-t border-border pt-5">
                      <legend className="mb-2 text-sm font-medium text-foreground">
                        How should the network classify you?
                      </legend>
                      {OCCUPATIONS.map((item) => (
                        <label key={item.value} className={CHOICE}>
                          <input
                            type="radio"
                            name="occupation"
                            className={RADIO}
                            checked={occupationMode === item.value}
                            onChange={() => setOccupationMode(item.value)}
                          />
                          <span>
                            <span className="block text-sm font-semibold text-foreground">{item.label}</span>
                            <span className="mt-0.5 block text-xs leading-5 text-muted-foreground">{item.hint}</span>
                          </span>
                        </label>
                      ))}
                    </fieldset>
                  ) : (
                    <p className="rounded-md bg-surface-muted px-3 py-2.5 text-sm leading-6 text-text-secondary">
                      Finish a personal identity first. You can create the organisation passport immediately after
                      publishing.
                    </p>
                  )}
                </div>
              ) : null}
              {current.id === "presence" ? (
                <div className="space-y-4">
                  <div>
                    <FieldLabel htmlFor="onboarding-handle" optional>
                      Public handle
                    </FieldLabel>
                    <div className="mt-1.5 flex min-w-0 items-center rounded-md border border-input bg-white focus-within:ring-2 focus-within:ring-ring">
                      <span className="shrink-0 pl-3 text-sm text-muted-foreground" aria-hidden>
                        @
                      </span>
                      <Input
                        id="onboarding-handle"
                        value={handle}
                        onChange={(event) => setHandle(sanitizeHandleInput(event.target.value))}
                        placeholder={suggested}
                        autoCapitalize="none"
                        autoCorrect="off"
                        spellCheck={false}
                        aria-describedby="onboarding-handle-hint"
                        className={cn(CONTROL, "min-w-0 border-0 pl-1 focus-visible:ring-0")}
                      />
                    </div>
                    <Hint id="onboarding-handle-hint">
                      <span className="break-all">
                        {host}
                        {personPublicHref(normalizeHandle(handle) || suggested, occupationMode)}
                      </span>
                      . Skip to keep a generated handle for now.
                    </Hint>
                  </div>
                  <div>
                    <FieldLabel htmlFor="onboarding-headline" optional>
                      Professional headline
                    </FieldLabel>
                    <Input
                      id="onboarding-headline"
                      value={headline}
                      onChange={(event) => setHeadline(event.target.value)}
                      placeholder="Interior fit-out lead · Bengaluru"
                      className={cn(CONTROL, "mt-1.5")}
                    />
                  </div>
                  <div>
                    <FieldLabel htmlFor="onboarding-languages" optional>
                      Languages
                    </FieldLabel>
                    <Input
                      id="onboarding-languages"
                      value={languages}
                      onChange={(event) => setLanguages(event.target.value)}
                      placeholder="English, Hindi, Kannada"
                      className={cn(CONTROL, "mt-1.5")}
                    />
                  </div>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <FieldLabel htmlFor="onboarding-city" optional>
                        City
                      </FieldLabel>
                      <Input
                        id="onboarding-city"
                        value={city}
                        autoComplete="address-level2"
                        onChange={(event) => setCity(event.target.value)}
                        className={cn(CONTROL, "mt-1.5")}
                      />
                    </div>
                    <div>
                      <FieldLabel htmlFor="onboarding-state" optional>
                        State
                      </FieldLabel>
                      <Input
                        id="onboarding-state"
                        value={state}
                        autoComplete="address-level1"
                        onChange={(event) => setState(event.target.value)}
                        className={cn(CONTROL, "mt-1.5")}
                      />
                    </div>
                  </div>
                </div>
              ) : null}
              {current.id === "craft" ? (
                <div className="space-y-4">
                  <div>
                    <FieldLabel htmlFor="onboarding-title" optional>
                      Professional title
                    </FieldLabel>
                    <select
                      id="onboarding-title"
                      className={cn(SELECT_CLASS, "mt-1.5")}
                      value={professionalTitle}
                      onChange={(event) => setProfessionalTitle(event.target.value as ProfessionalTitle | "")}
                    >
                      <option value="">Not specified yet</option>
                      {PROFESSIONAL_TITLES.map((title) => (
                        <option key={title.id} value={title.id}>
                          {title.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <FieldLabel htmlFor="onboarding-specialisation" optional>
                      Specialisation
                    </FieldLabel>
                    <Input
                      id="onboarding-specialisation"
                      value={specialisation}
                      onChange={(event) => setSpecialisation(event.target.value)}
                      placeholder="Joinery, HVAC, residential interiors…"
                      className={cn(CONTROL, "mt-1.5")}
                    />
                  </div>
                  <div>
                    <FieldLabel htmlFor="onboarding-skill" optional>
                      A skill you want found for
                    </FieldLabel>
                    <Input
                      id="onboarding-skill"
                      value={skill}
                      onChange={(event) => setSkill(event.target.value)}
                      placeholder="Joinery, HVAC, AutoCAD…"
                      className={cn(CONTROL, "mt-1.5")}
                    />
                  </div>
                  <div>
                    <FieldLabel htmlFor="onboarding-service" optional>
                      A service you offer
                    </FieldLabel>
                    <Input
                      id="onboarding-service"
                      value={service}
                      onChange={(event) => setService(event.target.value)}
                      placeholder="Turnkey interiors, steel fabrication…"
                      aria-describedby="onboarding-service-hint"
                      className={cn(CONTROL, "mt-1.5")}
                    />
                    <Hint id="onboarding-service-hint">
                      Skip if you are looking for work rather than selling a service.
                    </Hint>
                  </div>
                </div>
              ) : null}
              {current.id === "proof" ? (
                <div className="space-y-5">
                  <SubGroup title="Photo">
                    <div>
                      <FieldLabel htmlFor="onboarding-photo" optional>
                        Profile photograph
                      </FieldLabel>
                      <input
                        id="onboarding-photo"
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        aria-describedby="onboarding-photo-status"
                        className="mt-1.5 block w-full min-w-0 text-sm text-text-secondary file:mr-3 file:h-11 file:cursor-pointer file:rounded-md file:border file:border-border file:bg-white file:px-3 file:text-sm file:font-medium file:text-foreground hover:file:bg-surface-muted sm:file:h-9"
                        onChange={(event) => {
                          const file = event.target.files?.[0];
                          if (!file) return;
                          const previewUrl = URL.createObjectURL(file);
                          start(async () => {
                            const data = new FormData();
                            data.set("file", file);
                            data.set("kind", "avatar");
                            const result = await uploadPublicMedia(data);
                            if (!result.ok) {
                              URL.revokeObjectURL(previewUrl);
                              setError(result.error);
                            } else {
                              setPhotoSaved(true);
                              setLocalPhotoUrl(previewUrl);
                            }
                          });
                        }}
                      />
                      <p id="onboarding-photo-status" className="mt-1.5 text-xs" aria-live="polite">
                        {photoSaved ? (
                          <span className="font-medium text-success">Photograph saved.</span>
                        ) : (
                          <span className="text-muted-foreground">
                            JPG, PNG or WebP. A clear face photo helps people recognise you on site.
                          </span>
                        )}
                      </p>
                    </div>
                  </SubGroup>
                  <SubGroup title="Experience">
                    <div>
                      <FieldLabel htmlFor="onboarding-role" optional>
                        A role you have held
                      </FieldLabel>
                      <Input
                        id="onboarding-role"
                        value={role}
                        onChange={(event) => setRole(event.target.value)}
                        placeholder="Site supervisor"
                        className={cn(CONTROL, "mt-1.5")}
                      />
                    </div>
                    <div>
                      <FieldLabel htmlFor="onboarding-org" optional>
                        Organisation
                      </FieldLabel>
                      <Input
                        id="onboarding-org"
                        value={organisation}
                        onChange={(event) => setOrganisation(event.target.value)}
                        className={cn(CONTROL, "mt-1.5")}
                      />
                    </div>
                    <label className="flex min-h-11 cursor-pointer items-center gap-3 text-sm text-foreground">
                      <input
                        type="checkbox"
                        className="size-4 shrink-0 accent-brand"
                        checked={isCurrent}
                        onChange={(event) => setIsCurrent(event.target.checked)}
                      />
                      This is my current role
                    </label>
                  </SubGroup>
                  <SubGroup title="Project and evidence">
                    <div>
                      <FieldLabel htmlFor="onboarding-project" optional>
                        A project you delivered
                      </FieldLabel>
                      <Input
                        id="onboarding-project"
                        value={projectName}
                        onChange={(event) => setProjectName(event.target.value)}
                        placeholder="Residence fit-out, Koramangala"
                        className={cn(CONTROL, "mt-1.5")}
                      />
                    </div>
                    <div>
                      <FieldLabel htmlFor="onboarding-evidence" optional>
                        Evidence note
                      </FieldLabel>
                      <Input
                        id="onboarding-evidence"
                        value={evidenceNote}
                        onChange={(event) => setEvidenceNote(event.target.value)}
                        placeholder="Site photos, drawings or a credential you can attach later"
                        aria-describedby="onboarding-evidence-hint"
                        className={cn(CONTROL, "mt-1.5")}
                      />
                      <Hint id="onboarding-evidence-hint">
                        This is claimed until you attach a file from the passport workspace. It will not appear as
                        verified.
                      </Hint>
                    </div>
                  </SubGroup>
                </div>
              ) : null}
              {current.id === "availability" ? (
                <fieldset className="space-y-2">
                  <legend className="sr-only">What are you available for?</legend>
                  {AVAILABILITY.map((item) => (
                    <label key={item.value} className={cn(CHOICE, "items-center text-sm font-medium text-foreground")}>
                      <input
                        type="radio"
                        name="availability"
                        className={cn(RADIO, "mt-0")}
                        checked={availability === item.value}
                        onChange={() => setAvailability(item.value)}
                      />
                      {item.label}
                    </label>
                  ))}
                </fieldset>
              ) : null}
              {current.id === "publish" ? (
                <div className="space-y-4 text-sm">
                  <div className="rounded-lg border border-border bg-surface-muted p-4">
                    <p className="type-card break-words text-foreground">{fullName || "Unnamed professional"}</p>
                    <p className="mt-1 break-words text-text-secondary">
                      {headline || "Add a headline after publishing if you skipped it."}
                    </p>
                    <dl className="mt-3 grid gap-x-4 gap-y-2 text-xs sm:grid-cols-3">
                      <div className="min-w-0">
                        <dt className="text-muted-foreground">Handle</dt>
                        <dd className="mt-0.5 break-all font-medium text-foreground">@{handle || suggested}</dd>
                      </div>
                      <div className="min-w-0">
                        <dt className="text-muted-foreground">Location</dt>
                        <dd className="mt-0.5 font-medium text-foreground">{city || "Location later"}</dd>
                      </div>
                      <div className="min-w-0">
                        <dt className="text-muted-foreground">Type</dt>
                        <dd className="mt-0.5 font-medium capitalize text-foreground">
                          {accountKind === "organisation" ? "Organisation next" : occupationMode.replaceAll("_", " ")}
                        </dd>
                      </div>
                    </dl>
                  </div>
                  <p className="leading-6 text-text-secondary">
                    This passport is yours. You can keep adding evidence from the workspace.
                  </p>
                  {accountKind === "organisation" ? (
                    <p className="leading-6 text-text-secondary">
                      After publishing you will be taken to{" "}
                      <Link className="font-medium text-brand underline-offset-4 hover:underline" href="/companies/new">
                        create the organisation
                      </Link>
                      .
                    </p>
                  ) : null}
                </div>
              ) : null}
              {error ? (
                <p id="onboarding-error" className="text-sm text-destructive" role="alert">
                  {error}
                </p>
              ) : null}
              {/* Phones: edge to edge inside the card (its p-3.5) and flush with its bottom edge. */}
              <div className="sticky bottom-[var(--shell-bottom-bar,calc(3.5rem+1px+env(safe-area-inset-bottom)))] z-10 -mx-3.5 -mb-3.5 flex items-center gap-2 rounded-b-lg border-t border-border bg-white/95 px-3.5 pt-3 pb-[calc(0.75rem+var(--shell-bottom-safe,0px))] backdrop-blur-md sm:static sm:mx-0 sm:mb-0 sm:rounded-none sm:border-t-0 sm:bg-transparent sm:px-0 sm:pb-0 sm:pt-2 sm:backdrop-blur-none">
                {step > 0 ? (
                  <Button
                    type="button"
                    variant="outline"
                    className="h-11 sm:h-10"
                    onClick={() => setStep((value) => Math.max(0, value - 1))}
                  >
                    Back
                  </Button>
                ) : null}
                {step > 0 && current.id !== "publish" ? (
                  <Button
                    type="button"
                    variant="ghost"
                    className="h-11 sm:h-10"
                    disabled={pending}
                    onClick={() =>
                      start(async () => {
                        setError(null);
                        const nextStep = Math.min(ONBOARDING_STEPS.length - 1, step + 1);
                        const saved = await persist(nextStep, false);
                        if (!saved) return;
                        setStep(nextStep);
                      })
                    }
                  >
                    Skip
                  </Button>
                ) : null}
                <Button
                  type="submit"
                  className="ml-auto h-11 min-w-32 sm:h-10"
                  disabled={pending || (current.id === "identity" && fullName.trim().length < 2)}
                  aria-busy={pending}
                >
                  {pending ? "Saving…" : current.id === "publish" ? "Publish passport" : "Continue"}
                </Button>
              </div>
            </form>
          </div>
          {fullName.trim().length >= 2 ? (
            <div className="text-center">
              <button
                type="button"
                className="inline-flex min-h-11 items-center text-sm font-medium text-brand underline-offset-4 hover:underline focus-visible:underline focus-visible:outline-none disabled:opacity-50"
                disabled={pending}
                onClick={() =>
                  start(async () => {
                    setError(null);
                    const saved = await saveOnboardingProgress(progressPayload(false, step));
                    if (!saved.ok) {
                      setError(saved.error);
                      return;
                    }
                    const skipped = await skipRemainingOnboarding();
                    if (!skipped.ok) {
                      setError(skipped.error);
                      return;
                    }
                    finishDraft();
                    router.replace(accountKind === "organisation" ? "/companies/new" : nextPath || "/feed");
                    router.refresh();
                  })
                }
              >
                {joinInvite && accountKind !== "organisation" ? "Finish later and join the team" : "Finish later and go to the network"}
              </button>
            </div>
          ) : null}
          {autosave ? (
            <div className="text-center">
              <DraftSavedNote savedAt={draft.savedAt} />
            </div>
          ) : null}
        </div>
        {showPreview ? (
          <aside aria-label="Passport preview" className="sticky top-24 hidden space-y-2.5 lg:block">
            <div className="flex items-baseline justify-between gap-2">
              <p className="type-micro text-muted-foreground">Live preview</p>
              <p className="text-xs text-muted-foreground">Updates as you type</p>
            </div>
            <PassportPreviewCard data={previewData} />
          </aside>
        ) : null}
      </div>
    </div>
  );
}
