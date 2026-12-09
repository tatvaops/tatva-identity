"use client";

import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Check } from "lucide-react";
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
import { defaultHandleFromName, normalizeHandle, ONBOARDING_STEPS, type OnboardingAccountKind } from "@/lib/domain/onboarding";
import { PROFESSIONAL_TITLES } from "@/lib/domain/professional-titles";
import type { AvailabilityStatus, OccupationMode, ProfessionalTitle, PublicProfile } from "@/lib/types/identity";

const OCCUPATIONS: { value: OccupationMode; label: string; hint: string }[] = [
  { value: "white_collar", label: "Professional", hint: "Architecture, design, engineering, project management" },
  { value: "freelancer", label: "Independent professional", hint: "Consulting, design or specialist services" },
  { value: "blue_collar", label: "Skilled trade / gig worker", hint: "Site, fabrication, finishing and allied trades" },
  { value: "contractor", label: "Contractor", hint: "Crew, contracting or specialist execution" },
];

const AVAILABILITY: { value: AvailabilityStatus; label: string }[] = [
  { value: "open_to_opportunities", label: "Open to opportunities" },
  { value: "open_to_jobs", label: "Open to jobs" },
  { value: "open_to_gigs", label: "Open to gigs" },
  { value: "available_immediately", label: "Available immediately" },
  { value: "not_looking", label: "Not looking right now" },
];

const STEP_COPY: Record<string, { title: string; body: string }> = {
  identity: { title: "What is your name?", body: "Name is required. Everything else can be skipped and added later." },
  type: { title: "Who is this passport for?", body: "Choose the kind of identity you are setting up." },
  presence: { title: "How should people find you?", body: "Handle, headline, and location help clients and employers recognise you." },
  craft: { title: "What do you do?", body: "Title, specialisation, and a first skill decide where you appear in search." },
  proof: { title: "Add first proof of your work", body: "A photo, role, and project stay claimed until confirmed." },
  availability: { title: "What are you available for?", body: "Change this any time from your passport." },
  publish: { title: "Review and publish", body: "Check what appears on your passport. You can keep editing after." },
};

const CONTROL = "h-11 sm:h-10";
const SELECT_CLASS =
  "h-11 w-full rounded-md border border-input bg-white px-3 text-sm text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring sm:h-10";
const CHOICE =
  "flex min-h-14 cursor-pointer items-start gap-3 rounded-lg border border-border bg-white p-3.5 transition-colors hover:border-border-strong has-[:checked]:border-brand has-[:checked]:bg-secondary/50 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring";
const RADIO = "mt-0.5 size-4 shrink-0 accent-brand";

function FieldLabel({ htmlFor, children, optional = false }: { htmlFor: string; children: React.ReactNode; optional?: boolean }) {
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
}: {
  profile: PublicProfile;
  initialStep?: number;
  nextPath?: string;
}) {
  const router = useRouter();
  const [step, setStep] = useState(initialStep);
  const [error, setError] = useState<string | null>(null);
  const [photoSaved, setPhotoSaved] = useState(Boolean(profile.avatarPath));
  const [pending, start] = useTransition();
  const [fullName, setFullName] = useState(profile.fullName === "New professional" ? "" : profile.fullName);
  const [accountKind, setAccountKind] = useState<OnboardingAccountKind>("individual");
  const [occupationMode, setOccupationMode] = useState<OccupationMode>(profile.occupationMode);
  const [professionalTitle, setProfessionalTitle] = useState<ProfessionalTitle | "">(profile.professionalTitle ?? "");
  const [specialisation, setSpecialisation] = useState(profile.specialisation ?? "");
  const [handle, setHandle] = useState(profile.handle.startsWith("u-") ? "" : profile.handle);
  const [headline, setHeadline] = useState(profile.headline ?? "");
  const [skill, setSkill] = useState("");
  const [service, setService] = useState("");
  const [city, setCity] = useState(profile.city ?? "");
  const [state, setState] = useState(profile.state ?? "");
  const [languages, setLanguages] = useState(profile.languages.join(", "));
  const [role, setRole] = useState("");
  const [organisation, setOrganisation] = useState("");
  const [isCurrent, setIsCurrent] = useState(true);
  const [projectName, setProjectName] = useState("");
  const [evidenceNote, setEvidenceNote] = useState("");
  const [availability, setAvailability] = useState<AvailabilityStatus>(
    profile.availabilityStatus === "not_looking" ? "open_to_opportunities" : profile.availabilityStatus,
  );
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

  async function saveStepExtras() {
    if (current.id === "craft" && skill.trim().length >= 2) {
      const result = await addSkill({ name: skill });
      if (!result.ok) {
        setError(result.error);
        return false;
      }
    }
    if (current.id === "craft" && service.trim().length >= 2) {
      const result = await addProfileService({
        name: service,
        description: "",
        locations: city,
        availabilityLabel: "",
      });
      if (!result.ok) {
        setError(result.error);
        return false;
      }
    }
    if (current.id === "proof" && role.trim().length >= 2) {
      const result = await addExperience({
        title: role,
        organisationName: organisation,
        locationLabel: city,
        startDate: "",
        endDate: "",
        responsibilities: "",
        isCurrent,
      });
      if (!result.ok) {
        setError(result.error);
        return false;
      }
    }
    if (current.id === "proof" && projectName.trim().length >= 2) {
      const result = await addOptedInProject({
        name: projectName,
        summary: "",
        city,
        roleTitle: role,
      });
      if (!result.ok) {
        setError(result.error);
        return false;
      }
    }
    if (current.id === "proof" && evidenceNote.trim().length >= 4) {
      const result = await addEvidenceItem({
        claimKind: "portfolio",
        note: evidenceNote,
      });
      if (!result.ok) {
        setError(result.error);
        return false;
      }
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

  return (
    <div className="mx-auto max-w-xl space-y-4 sm:space-y-5">
      <header>
        <p className="type-micro text-brand">Tatva</p>
        <p className="type-display mt-1 text-[1.85rem] tracking-[0.02em] text-foreground sm:mt-1.5 sm:text-[2.25rem]">IDENTITI</p>
        <h1 className="mt-2 text-base font-semibold tracking-tight text-foreground sm:mt-3 sm:text-xl">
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
                index === step ? "font-semibold text-foreground" : index < step ? "text-text-secondary" : "text-muted-foreground",
              )}
            >
              {index < step ? <Check className="size-3 shrink-0 text-brand" aria-hidden /> : null}
              <span className="truncate">{item.label}</span>
              {index < step ? <span className="sr-only"> (done)</span> : null}
            </li>
          ))}
        </ol>
      </div>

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
                <legend className="mb-2 text-sm font-medium text-foreground">Are you setting up a person or an organisation?</legend>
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
                  <legend className="mb-2 text-sm font-medium text-foreground">How should the network classify you?</legend>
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
                  Finish a personal identity first. You can create the organisation passport immediately after publishing.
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
                    onChange={(event) => setHandle(normalizeHandle(event.target.value))}
                    placeholder={suggested}
                    autoCapitalize="none"
                    autoCorrect="off"
                    spellCheck={false}
                    aria-describedby="onboarding-handle-hint"
                    className={cn(CONTROL, "min-w-0 border-0 pl-1 focus-visible:ring-0")}
                  />
                </div>
                <Hint id="onboarding-handle-hint">
                  <span className="break-all">identiti.withtatva.ai/{handle || suggested}</span>. Skip to keep a generated
                  handle for now.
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
                <Hint id="onboarding-service-hint">Skip if you are looking for work rather than selling a service.</Hint>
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
                      start(async () => {
                        const data = new FormData();
                        data.set("file", file);
                        data.set("kind", "avatar");
                        const result = await uploadPublicMedia(data);
                        if (!result.ok) setError(result.error);
                        else setPhotoSaved(true);
                      });
                    }}
                  />
                  <p id="onboarding-photo-status" className="mt-1.5 text-xs" aria-live="polite">
                    {photoSaved ? (
                      <span className="font-medium text-success">Photograph saved.</span>
                    ) : (
                      <span className="text-muted-foreground">JPG, PNG or WebP. A clear face photo helps people recognise you on site.</span>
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
                    This is claimed until you attach a file from the passport workspace. It will not appear as verified.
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
              <p className="leading-6 text-text-secondary">This passport is yours. You can keep adding evidence from the workspace.</p>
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
          <div className="sticky bottom-[calc(3.5rem+1px+env(safe-area-inset-bottom))] z-10 -mx-5 flex items-center gap-2 border-t border-border bg-white/95 px-5 py-3 backdrop-blur-md sm:static sm:mx-0 sm:border-t-0 sm:bg-transparent sm:px-0 sm:pb-0 sm:pt-2 sm:backdrop-blur-none">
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
                router.replace(accountKind === "organisation" ? "/companies/new" : nextPath || "/feed");
                router.refresh();
              })
            }
          >
            Finish later and go to the network
          </button>
        </div>
      ) : null}
    </div>
  );
}
