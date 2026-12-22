"use client";

import { useEffect, useState, type ReactNode } from "react";
import { useForm, useWatch, type Resolver } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import type { z } from "zod";
import { useRouter, useSearchParams } from "next/navigation";
import { Lock } from "lucide-react";
import { toast } from "sonner";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { PhotoFrame } from "@/components/identity/media-photo";
import { CoverBand, InitialsAvatar } from "@/components/identity/visuals";
import { useSession } from "@/components/providers/session-provider";
import {
  CheckRow,
  controlClass,
  EditWindow,
  Field,
  footerButtonClass,
  Group,
  invalid,
  Pair,
  selectClass,
} from "@/features/profile/edit-field";
import {
  addCertification,
  addEducation,
  addExperience,
  addOptedInProject,
  addProfileService,
  addSkill,
  addSkillFact,
  addPortfolioItem,
  endorseSkill,
  requestVerification,
  updateAvailability,
  updateCertification,
  updateEducation,
  updateExperience,
  updatePortfolioItem,
  updateProfileAbout,
  updateProfileService,
  updateSkill,
  updateSkillFact,
} from "@/lib/actions/profile";
import type { ActionResult } from "@/lib/actions/shared";
import type {
  CertificationFields,
  EducationFields,
  ExperienceFields,
  PassportEntryEdit,
  ServiceFields,
  SkillFactFields,
  SkillFields,
  WorkPhotoFields,
} from "@/lib/data/profile-write";
import { uploadPublicMedia } from "@/lib/media/client-upload";
import { IMAGE_MAX_BYTES, IMAGE_TYPES, MB } from "@/lib/media/upload-rules";
import {
  aboutSchema,
  availabilitySchema,
  certificationSchema,
  educationSchema,
  experienceSchema,
  portfolioItemSchema,
  profileServiceSchema,
  projectSchema,
  skillFactSchema,
  skillSchema,
  verificationRequestSchema,
  workPhotoDetailsSchema,
} from "@/lib/domain/profile-schemas";
import { CREDENTIAL_CATEGORIES } from "@/lib/domain/credentials";
import type { PassportEditor } from "@/lib/domain/passport-links";
import { OPEN_EDITOR_EVENT, type OpenEditorDetail } from "@/features/passport/editor-events";
import { hueFromId, initialsFromName } from "@/lib/domain/passport-strength";
import { PROFESSIONAL_TITLES } from "@/lib/domain/professional-titles";
import type { PublicProfile } from "@/lib/types/identity";
import { cn } from "@/lib/utils";

type Editor =
  | "about"
  | "experience"
  | "skill"
  | "certification"
  | "education"
  | "project"
  | "availability"
  | "service"
  | "verification"
  | "photo"
  | "evidence"
  | "skillFact"
  | null;

export function ProfileEditors({
  profile,
  canEdit,
}: {
  profile: PublicProfile;
  canEdit: boolean;
}) {
  const session = useSession();
  const [open, setOpen] = useState<Editor>(null);
  if (!canEdit || session.profile?.id !== profile.id) return null;
  return (
    <>
      <Button variant="outline" size="sm" onClick={() => setOpen("about")}>
        Edit profile
      </Button>
      <AboutDialog profile={profile} open={open === "about"} onClose={() => setOpen(null)} onMore={setOpen} />
      <ExperienceDialog open={open === "experience"} onClose={() => setOpen(null)} />
      <SkillDialog open={open === "skill"} onClose={() => setOpen(null)} />
      <CertificationDialog open={open === "certification"} onClose={() => setOpen(null)} />
      <ProjectDialog open={open === "project"} onClose={() => setOpen(null)} />
      <AvailabilityDialog profile={profile} open={open === "availability"} onClose={() => setOpen(null)} />
      <ServiceDialog open={open === "service"} onClose={() => setOpen(null)} />
      <VerificationDialog open={open === "verification"} onClose={() => setOpen(null)} />
      <PhotoDialog open={open === "photo"} onClose={() => setOpen(null)} />
    </>
  );
}

export function EndorseSkillButton({ profileSkillId }: { profileSkillId: string }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  return (
    <span className="mt-1 block">
      <Button
        type="button"
        size="sm"
        variant="outline"
        disabled={pending}
        onClick={async () => {
          setPending(true);
          const result = await endorseSkill({ profileSkillId });
          setPending(false);
          if (!result.ok) {
            setError(result.error);
            return;
          }
          router.refresh();
        }}
      >
        Endorse
      </Button>
      {error ? <span className="mt-1 block text-[11px] text-destructive">{error}</span> : null}
    </span>
  );
}

/**
 * A button that opens one edit window. `?edit=<kind>` in the address opens it too, so a link such
 * as "Add a photo" lands on the upload itself, and so does openSectionEditor(kind)
 * (src/features/passport/editor-events.ts) from elsewhere on the page. Render each kind once per page.
 */
export function ProfileSectionEdit({
  kind,
  label,
  variant = "ghost",
  className,
  size = "sm",
  icon,
  hideLabel = false,
  trigger = true,
}: {
  kind: PassportEditor;
  label: string;
  variant?: "ghost" | "outline" | "default";
  className?: string;
  /** Button size. "touch" is 44px on phones and 36px from sm up. */
  size?: "sm" | "touch" | "icon";
  /** Drawn before the label. */
  icon?: ReactNode;
  /** The label stays for screen readers only: an icon button. */
  hideLabel?: boolean;
  /** False renders the window without a button, for a page whose links open it with `?edit=<kind>`. */
  trigger?: boolean;
}) {
  const { profile } = useSession();
  const asked = useSearchParams().get("edit") === kind;
  const [clicked, setClicked] = useState(false);
  // The address only catches up once the page has refreshed, so remember that this window was closed.
  const [dismissed, setDismissed] = useState(false);
  const ready = Boolean(profile);
  // openSectionEditor(kind) elsewhere on the page opens this window without loading the page again.
  useEffect(() => {
    if (!ready) return;
    const onOpen = (event: Event) => {
      const detail = (event as CustomEvent<OpenEditorDetail>).detail;
      if (!detail || detail.kind !== kind || detail.handled) return;
      detail.handled = true;
      setClicked(true);
    };
    window.addEventListener(OPEN_EDITOR_EVENT, onOpen);
    return () => window.removeEventListener(OPEN_EDITOR_EVENT, onOpen);
  }, [kind, ready]);
  if (dismissed && !asked) setDismissed(false);
  if (!profile) return null;
  const open = clicked || (asked && !dismissed);
  const close = () => {
    setClicked(false);
    if (!asked) return;
    setDismissed(true);
    // Drop `edit` so a reload does not reopen the window, without asking the server for the page again.
    const params = new URLSearchParams(window.location.search);
    params.delete("edit");
    const query = params.toString();
    window.history.replaceState(null, "", `${window.location.pathname}${query ? `?${query}` : ""}`);
  };
  return (
    <>
      {trigger ? (
        <Button
          variant={variant}
          size={size}
          className={className}
          aria-label={hideLabel ? label : undefined}
          aria-haspopup="dialog"
          onClick={() => setClicked(true)}
        >
          {icon}
          {hideLabel ? null : label}
        </Button>
      ) : null}
      {kind === "about" && <AboutDialog profile={profile} open={open} onClose={close} />}
      {kind === "experience" && <ExperienceDialog open={open} onClose={close} />}
      {kind === "skill" && <SkillDialog open={open} onClose={close} />}
      {kind === "certification" && <CertificationDialog open={open} onClose={close} />}
      {kind === "education" && <EducationDialog open={open} onClose={close} />}
      {kind === "project" && <ProjectDialog open={open} onClose={close} />}
      {kind === "availability" && <AvailabilityDialog profile={profile} open={open} onClose={close} />}
      {kind === "service" && <ServiceDialog open={open} onClose={close} />}
      {kind === "photo" && <PhotoDialog open={open} onClose={close} />}
      {kind === "verification" && <VerificationDialog open={open} onClose={close} />}
      {kind === "evidence" && <EvidenceDialog open={open} onClose={close} />}
      {kind === "skillFact" && <SkillFactDialog open={open} onClose={close} />}
    </>
  );
}

const IMAGE_TYPE_NAMES: Record<string, string> = {
  "image/jpeg": "JPEG",
  "image/png": "PNG",
  "image/webp": "WebP",
  "image/gif": "GIF",
};
const IMAGE_ACCEPT = IMAGE_TYPES.join(",");
const IMAGE_NAMES = IMAGE_TYPES.map((type) => IMAGE_TYPE_NAMES[type] ?? type);
/** e.g. "JPEG, PNG, WebP or GIF, up to 5 MB", read from the upload rules. */
const IMAGE_RULE = `${IMAGE_NAMES.slice(0, -1).join(", ")} or ${IMAGE_NAMES.at(-1)}, up to ${Math.round(IMAGE_MAX_BYTES / MB)} MB`;

const AUDIENCES = [
  { value: "public", label: "Everyone" },
  { value: "connections", label: "Connections" },
  { value: "recruiters", label: "Recruiters" },
  { value: "private", label: "Only you" },
] as const;

/** Same wording as the choices in onboarding. */
const WORK_KINDS = [
  { value: "white_collar", label: "Professional" },
  { value: "freelancer", label: "Independent professional" },
  { value: "blue_collar", label: "Skilled trade / gig worker" },
  { value: "contractor", label: "Contractor" },
] as const;

/** Plain words for the two title ids whose stored labels are internal terms. */
const TITLE_LABELS: Record<string, string> = {
  white_collar: "Office or design professional",
  blue_collar: "Site worker",
};

const CHECKS = [
  { value: "identity", label: "Identity", line: "That you are the person named on this passport." },
  { value: "employment", label: "Employment", line: "That you worked where your passport says you did." },
  { value: "trade", label: "Trade", line: "That you practise the trade you list." },
] as const;

/** What the server clears when the member asks to delete their private figures. */
const PRIVATE_FIGURES = ["dailyRateInr", "monthlySalaryInr", "noticePeriod"] as const;

const NOT_SENT = "That didn't go through. Check your connection, then try again.";

/** Shared save handling: server error line and toast, success toast, close and refresh. */
function useSaved(onClose: () => void) {
  const router = useRouter();
  const [serverError, setServerError] = useState<string | null>(null);
  const settle = (result: ActionResult, message: string, reset?: () => void) => {
    if (!result.ok) {
      setServerError(result.error);
      toast.error(result.error);
      return;
    }
    setServerError(null);
    reset?.();
    toast.success(message);
    onClose();
    router.refresh();
  };
  /** Runs a save and settles it. A request that never arrived is an error too, not a silent stop. */
  const save = async (run: () => Promise<ActionResult>, message: string, reset?: () => void) => {
    let result: ActionResult;
    try {
      result = await run();
    } catch {
      result = { ok: false, error: NOT_SENT };
    }
    settle(result, message, reset);
  };
  const close = () => {
    setServerError(null);
    onClose();
  };
  return { serverError, setServerError, settle, save, close };
}

/** An add window opened on an existing entry: its id and the values to start from. */
type EntryEdit<Values> = { id: string; values: Values };

/** Window props shared by the add windows that also edit. */
type EntryWindowProps<Values> = { open: boolean; onClose: () => void; edit?: EntryEdit<Values> };

/**
 * The edit window for one passport entry: the matching add window in edit mode.
 * The passport page passes the entry as plain data.
 */
export function PassportEntryEditor({ entry, open, onClose }: { entry: PassportEntryEdit; open: boolean; onClose: () => void }) {
  switch (entry.kind) {
    case "experience":
      return <ExperienceDialog open={open} onClose={onClose} edit={entry} />;
    case "skill":
      return <SkillDialog open={open} onClose={onClose} edit={entry} />;
    case "service":
      return <ServiceDialog open={open} onClose={onClose} edit={entry} />;
    case "certification":
      return <CertificationDialog open={open} onClose={onClose} edit={entry} />;
    case "education":
      return <EducationDialog open={open} onClose={onClose} edit={entry} />;
    case "skillFact":
      return <SkillFactDialog open={open} onClose={onClose} edit={entry} />;
    case "workPhoto":
      return <EvidenceDialog open={open} onClose={onClose} edit={entry} />;
  }
}

function AboutDialog({
  profile,
  open,
  onClose,
  onMore,
}: {
  profile: PublicProfile;
  open: boolean;
  onClose: () => void;
  onMore?: (editor: Editor) => void;
}) {
  const { serverError, settle, close } = useSaved(onClose);
  const form = useForm({
    resolver: zodResolver(aboutSchema),
    defaultValues: {
      headline: profile.headline ?? "",
      about: profile.about ?? "",
      fullName: profile.fullName,
      website: profile.website ?? "",
      languages: profile.languages.join(", "),
      preferredWorkLocations: profile.preferredWorkLocations.join(", "),
      city: profile.city ?? "",
      locality: profile.locality ?? "",
      state: profile.state ?? "",
      arrangement: profile.arrangement,
      willingToRelocate: profile.willingToRelocate,
      willingToTravel: profile.willingToTravel,
      professionalTitle: profile.professionalTitle ?? "",
      emailVisibleTo: profile.emailVisibleTo,
      aboutVisibleTo: profile.aboutVisibleTo,
      locationVisibleTo: profile.locationVisibleTo,
    },
  });
  const errors = form.formState.errors;
  const headline = useWatch({ control: form.control, name: "headline" }) ?? "";
  const about = useWatch({ control: form.control, name: "about" }) ?? "";
  return (
    <EditWindow
      open={open}
      onClose={close}
      title="Edit details"
      description="What people read first on your passport."
      error={serverError}
      pending={form.formState.isSubmitting}
      onSubmit={form.handleSubmit(async (values) => {
        settle(await updateProfileAbout(values), "Details saved");
      })}
    >
      <Group title="About you">
        <Pair>
          <Field label="Full name" error={errors.fullName && "Enter your name, 2 to 80 letters."}>
            <Input className={controlClass} autoComplete="name" placeholder="Asha Kulkarni" {...invalid(errors.fullName)} {...form.register("fullName")} />
          </Field>
          <Field label="Professional title" optional>
            <select className={selectClass} {...form.register("professionalTitle")}>
              <option value="">Not specified</option>
              {PROFESSIONAL_TITLES.map((title) => (
                <option key={title.id} value={title.id}>
                  {TITLE_LABELS[title.id] ?? title.label}
                </option>
              ))}
            </select>
          </Field>
        </Pair>
        <Field
          label="Headline"
          optional
          count={{ used: headline.length, max: 160 }}
          error={errors.headline && "Keep the headline to 160 characters."}
          hint="One line under your name."
        >
          <Input className={controlClass} placeholder="Site engineer, residential towers" {...invalid(errors.headline)} {...form.register("headline")} />
        </Field>
        <Field
          label="Summary"
          optional
          count={{ used: about.length, max: 4000 }}
          error={errors.about && "Keep the summary to 4000 characters."}
        >
          <Textarea rows={5} placeholder="The work you do, the kind of projects you have handled and what you are good at." {...invalid(errors.about)} {...form.register("about")} />
        </Field>
      </Group>

      <Group title="Where you work">
        <Pair>
          <Field label="City" optional error={errors.city && "Keep the city to 80 characters."}>
            <Input className={controlClass} placeholder="Pune" {...invalid(errors.city)} {...form.register("city")} />
          </Field>
          <Field label="Locality" optional hint="An area of the city. Never a home address." error={errors.locality && "Keep the locality to 80 characters."}>
            <Input className={controlClass} placeholder="Baner" {...invalid(errors.locality)} {...form.register("locality")} />
          </Field>
        </Pair>
        <Pair>
          <Field label="State" optional error={errors.state && "Keep the state to 80 characters."}>
            <Input className={controlClass} placeholder="Maharashtra" {...invalid(errors.state)} {...form.register("state")} />
          </Field>
          <Field label="Arrangement">
            <select className={selectClass} {...form.register("arrangement")}>
              <option value="on_site">On site</option>
              <option value="hybrid">Hybrid</option>
              <option value="remote">Remote</option>
            </select>
          </Field>
        </Pair>
        <Field
          label="Preferred work locations"
          optional
          hint="Separate places with commas."
          error={errors.preferredWorkLocations && "Keep this to 240 characters."}
        >
          <Input className={controlClass} placeholder="Pune, Mumbai, Nashik" {...invalid(errors.preferredWorkLocations)} {...form.register("preferredWorkLocations")} />
        </Field>
        <div className="grid sm:grid-cols-2 sm:gap-x-3.5">
          <CheckRow input={<input type="checkbox" {...form.register("willingToRelocate")} />}>Willing to relocate</CheckRow>
          <CheckRow input={<input type="checkbox" {...form.register("willingToTravel")} />}>Willing to travel</CheckRow>
        </div>
      </Group>

      <Group title="Languages and website">
        <Pair>
          <Field label="Languages" optional hint="Separate languages with commas." error={errors.languages && "Keep this to 240 characters."}>
            <Input className={controlClass} placeholder="Marathi, Hindi, English" {...invalid(errors.languages)} {...form.register("languages")} />
          </Field>
          <Field label="Website" optional error={errors.website && "Keep the address to 200 characters."}>
            <Input className={controlClass} inputMode="url" autoComplete="url" placeholder="https://example.com" {...invalid(errors.website)} {...form.register("website")} />
          </Field>
        </Pair>
      </Group>

      <Group title="Who can see this">
        <Pair>
          <Field label="Summary">
            <select className={selectClass} {...form.register("aboutVisibleTo")}>
              {AUDIENCES.map((audience) => (
                <option key={audience.value} value={audience.value}>
                  {audience.label}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Location">
            <select className={selectClass} {...form.register("locationVisibleTo")}>
              {AUDIENCES.map((audience) => (
                <option key={audience.value} value={audience.value}>
                  {audience.label}
                </option>
              ))}
            </select>
          </Field>
        </Pair>
        <Pair>
          <Field label="Email">
            <select className={selectClass} {...form.register("emailVisibleTo")}>
              <option value="none">Nobody</option>
              <option value="connections">Connections</option>
              <option value="recruiters">Recruiters</option>
            </select>
          </Field>
        </Pair>
      </Group>

      {onMore ? (
        <Group title="More to add">
          <div className="flex flex-wrap gap-2">
            {(
              [
                ["photo", "Photo and cover"],
                ["experience", "Add a role"],
                ["skill", "Add a skill"],
                ["certification", "Add a credential"],
                ["project", "Add a project"],
                ["service", "Add a service"],
                ["verification", "Request a check"],
                ["availability", "Availability"],
              ] as const
            ).map(([editor, label]) => (
              <Button key={editor} type="button" variant="outline" className="h-11 sm:h-10" onClick={() => onMore(editor)}>
                {label}
              </Button>
            ))}
          </div>
        </Group>
      ) : null}
    </EditWindow>
  );
}

function ExperienceDialog({ open, onClose, edit }: EntryWindowProps<ExperienceFields>) {
  const { serverError, save, close } = useSaved(onClose);
  const form = useForm({
    resolver: zodResolver(experienceSchema),
    defaultValues: edit?.values ?? {
      title: "",
      organisationName: "",
      locationLabel: "",
      startDate: "",
      endDate: "",
      responsibilities: "",
      isCurrent: true,
    },
  });
  const errors = form.formState.errors;
  const isCurrent = useWatch({ control: form.control, name: "isCurrent" });
  return (
    <EditWindow
      open={open}
      onClose={close}
      title={edit ? "Edit role" : "Add a role"}
      description="Shown as stated by you until the organisation confirms it."
      error={serverError}
      pending={form.formState.isSubmitting}
      submitLabel={edit ? "Save changes" : "Add role"}
      onSubmit={form.handleSubmit(async (values) => {
        const role = { ...values, endDate: values.isCurrent ? "" : values.endDate };
        if (edit) await save(() => updateExperience({ ...role, id: edit.id }), "Role updated", () => form.reset(role));
        else await save(() => addExperience(role), "Role added", () => form.reset());
      })}
    >
      <Pair>
        <Field label="Role" error={errors.title && "Enter the role, 2 to 120 characters."}>
          <Input className={controlClass} placeholder="Site engineer" {...invalid(errors.title)} {...form.register("title")} />
        </Field>
        <Field label="Organisation" optional error={errors.organisationName && "Keep the name to 160 characters."}>
          <Input className={controlClass} autoComplete="organization" placeholder="Company or contractor name" {...invalid(errors.organisationName)} {...form.register("organisationName")} />
        </Field>
      </Pair>
      <Field label="Location" optional error={errors.locationLabel && "Keep the location to 120 characters."}>
        <Input className={controlClass} placeholder="Pune" {...invalid(errors.locationLabel)} {...form.register("locationLabel")} />
      </Field>
      <div>
        <CheckRow input={<input type="checkbox" {...form.register("isCurrent")} />}>I work here now</CheckRow>
        <div className="mt-1.5 grid gap-3.5 sm:grid-cols-2">
          <Field label="Start date" optional>
            <Input className={controlClass} type="date" {...form.register("startDate")} />
          </Field>
          {isCurrent ? null : (
            <Field label="End date" optional>
              <Input className={controlClass} type="date" {...form.register("endDate")} />
            </Field>
          )}
        </div>
      </div>
      <Field
        label="What you did"
        optional
        hint="One responsibility per line."
        error={errors.responsibilities && "Keep this to 2000 characters."}
      >
        <Textarea rows={4} placeholder="Checked reinforcement before each pour" {...invalid(errors.responsibilities)} {...form.register("responsibilities")} />
      </Field>
    </EditWindow>
  );
}

function SkillDialog({ open, onClose, edit }: EntryWindowProps<SkillFields>) {
  const { serverError, save, close } = useSaved(onClose);
  const form = useForm({
    resolver: zodResolver(skillSchema),
    defaultValues: edit?.values ?? { name: "", category: "", yearsExperience: "" },
  });
  const errors = form.formState.errors;
  return (
    <EditWindow
      open={open}
      onClose={close}
      title={edit ? "Edit skill" : "Add a skill"}
      description="Shown as stated by you. Work records and credentials can back it up later."
      error={serverError}
      pending={form.formState.isSubmitting}
      submitLabel={edit ? "Save changes" : "Add skill"}
      onSubmit={form.handleSubmit(async (values) => {
        if (edit) await save(() => updateSkill({ ...values, id: edit.id }), "Skill updated", () => form.reset(values));
        else await save(() => addSkill(values), "Skill added", () => form.reset());
      })}
    >
      <Field label="Skill" error={errors.name && "Enter the skill, 2 to 80 characters."}>
        <Input className={controlClass} placeholder="Modular kitchen installation" {...invalid(errors.name)} {...form.register("name")} />
      </Field>
      <Pair>
        <Field label="Category" optional error={errors.category && "Keep the category to 80 characters."}>
          <Input className={controlClass} placeholder="Joinery" {...invalid(errors.category)} {...form.register("category")} />
        </Field>
        <Field label="Years of experience" optional error={errors.yearsExperience && "Enter a number of years."}>
          <Input className={controlClass} inputMode="numeric" placeholder="6" {...invalid(errors.yearsExperience)} {...form.register("yearsExperience")} />
        </Field>
      </Pair>
    </EditWindow>
  );
}

function EducationDialog({ open, onClose, edit }: EntryWindowProps<EducationFields>) {
  const { serverError, save, close } = useSaved(onClose);
  const form = useForm({
    resolver: zodResolver(educationSchema),
    defaultValues: edit?.values ?? {
      institution: "",
      qualification: "",
      course: "",
      fieldOfStudy: "",
      startDate: "",
      endDate: "",
      credentialIdPublic: "",
    },
  });
  const errors = form.formState.errors;
  return (
    <EditWindow
      open={open}
      onClose={close}
      title={edit ? "Edit education or training" : "Add education or training"}
      description="Where you studied or trained. Certificates and licences go under credentials."
      error={serverError}
      pending={form.formState.isSubmitting}
      submitLabel={edit ? "Save changes" : "Add education"}
      onSubmit={form.handleSubmit(async (values) => {
        if (edit) await save(() => updateEducation({ ...values, id: edit.id }), "Education updated", () => form.reset(values));
        else await save(() => addEducation(values), "Education added", () => form.reset());
      })}
    >
      <Field label="Institution" error={errors.institution && "Enter the institution, 2 to 160 characters."}>
        <Input className={controlClass} placeholder="Government Polytechnic, Pune" {...invalid(errors.institution)} {...form.register("institution")} />
      </Field>
      <Pair>
        <Field label="Qualification" optional error={errors.qualification && "Keep this to 160 characters."}>
          <Input className={controlClass} placeholder="Diploma" {...invalid(errors.qualification)} {...form.register("qualification")} />
        </Field>
        <Field label="Course" optional error={errors.course && "Keep this to 160 characters."}>
          <Input className={controlClass} placeholder="Civil engineering" {...invalid(errors.course)} {...form.register("course")} />
        </Field>
      </Pair>
      <Field label="Field of study" optional error={errors.fieldOfStudy && "Keep this to 120 characters."}>
        <Input className={controlClass} placeholder="Construction technology" {...invalid(errors.fieldOfStudy)} {...form.register("fieldOfStudy")} />
      </Field>
      <Pair>
        <Field label="Start date" optional>
          <Input className={controlClass} type="date" {...form.register("startDate")} />
        </Field>
        <Field label="End date" optional>
          <Input className={controlClass} type="date" {...form.register("endDate")} />
        </Field>
      </Pair>
      <Field
        label="Public certificate number"
        optional
        hint="Only add a number you are happy for anyone to read."
        error={errors.credentialIdPublic && "Keep the number to 80 characters."}
      >
        <Input className={controlClass} {...invalid(errors.credentialIdPublic)} {...form.register("credentialIdPublic")} />
      </Field>
    </EditWindow>
  );
}

function CertificationDialog({ open, onClose, edit }: EntryWindowProps<CertificationFields>) {
  const { serverError, save, close } = useSaved(onClose);
  const form = useForm<z.infer<typeof certificationSchema>>({
    resolver: zodResolver(certificationSchema),
    defaultValues: edit?.values ?? {
      name: "",
      issuer: "",
      issueDate: "",
      expiryDate: "",
      credentialIdPublic: "",
      category: "certification",
    },
  });
  const errors = form.formState.errors;
  return (
    <EditWindow
      open={open}
      onClose={close}
      title={edit ? "Edit credential" : "Add a credential"}
      description="The name and issuer are shown on your passport. Any file you add stays private."
      error={serverError}
      pending={form.formState.isSubmitting}
      submitLabel={edit ? "Save changes" : "Add credential"}
      onSubmit={form.handleSubmit(async (values) => {
        if (edit) await save(() => updateCertification({ ...values, id: edit.id }), "Credential updated", () => form.reset(values));
        else await save(() => addCertification(values), "Credential added", () => form.reset());
      })}
    >
      <Pair>
        <Field label="Type">
          <select className={selectClass} {...form.register("category")}>
            {CREDENTIAL_CATEGORIES.map((category) => (
              <option key={category.id} value={category.id}>
                {category.label}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Issued by" optional error={errors.issuer && "Keep the issuer to 160 characters."}>
          <Input className={controlClass} placeholder="National Safety Council" {...invalid(errors.issuer)} {...form.register("issuer")} />
        </Field>
      </Pair>
      <Field label="Credential name" error={errors.name && "Enter the credential name, 2 to 160 characters."}>
        <Input className={controlClass} placeholder="Scaffolding safety certificate" {...invalid(errors.name)} {...form.register("name")} />
      </Field>
      <Pair>
        <Field label="Issue date" optional>
          <Input className={controlClass} type="date" {...form.register("issueDate")} />
        </Field>
        <Field label="Expiry date" optional hint="Leave empty if it does not expire.">
          <Input className={controlClass} type="date" {...form.register("expiryDate")} />
        </Field>
      </Pair>
      <Field
        label="Public credential number"
        optional
        hint="This number is shown on your passport. Leave it empty to keep it off."
        error={errors.credentialIdPublic && "Keep the number to 80 characters."}
      >
        <Input className={controlClass} {...invalid(errors.credentialIdPublic)} {...form.register("credentialIdPublic")} />
      </Field>
    </EditWindow>
  );
}

function ProjectDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { serverError, settle, close } = useSaved(onClose);
  const form = useForm({
    resolver: zodResolver(projectSchema),
    defaultValues: { name: "", summary: "", city: "", roleTitle: "" },
  });
  const errors = form.formState.errors;
  const summary = useWatch({ control: form.control, name: "summary" }) ?? "";
  return (
    <EditWindow
      open={open}
      onClose={close}
      title="Add a project"
      description="A project you worked on. It gets its own public page and shows on your passport as stated by you."
      error={serverError}
      pending={form.formState.isSubmitting}
      submitLabel="Add project"
      onSubmit={form.handleSubmit(async (values) => {
        settle(await addOptedInProject(values), "Project added", () => form.reset());
      })}
    >
      <Field label="Project name" error={errors.name && "Enter the project name, 2 to 160 characters."}>
        <Input className={controlClass} placeholder="Riverside Residences, Tower B" {...invalid(errors.name)} {...form.register("name")} />
      </Field>
      <Pair>
        <Field label="Your role" optional error={errors.roleTitle && "Keep the role to 120 characters."}>
          <Input className={controlClass} placeholder="Site engineer" {...invalid(errors.roleTitle)} {...form.register("roleTitle")} />
        </Field>
        <Field label="City" optional error={errors.city && "Keep the city to 80 characters."}>
          <Input className={controlClass} placeholder="Pune" {...invalid(errors.city)} {...form.register("city")} />
        </Field>
      </Pair>
      <Field
        label="About the project"
        optional
        count={{ used: summary.length, max: 500 }}
        error={errors.summary && "Keep this to 500 characters."}
      >
        <Textarea rows={4} placeholder="What was built and what you handled." {...invalid(errors.summary)} {...form.register("summary")} />
      </Field>
    </EditWindow>
  );
}

function AvailabilityDialog({
  profile,
  open,
  onClose,
}: {
  profile: PublicProfile;
  open: boolean;
  onClose: () => void;
}) {
  const { serverError, settle, close } = useSaved(onClose);
  const [clearSaved, setClearSaved] = useState(false);
  const form = useForm({
    resolver: zodResolver(availabilitySchema),
    defaultValues: {
      availabilityStatus: profile.availabilityStatus,
      occupationMode: profile.occupationMode,
      city: profile.city ?? "",
      preferredRoles: profile.preferredRoles.join(", "),
      dailyRateInr: "",
      monthlySalaryInr: "",
      noticePeriod: "",
    },
  });
  const errors = form.formState.errors;
  return (
    <EditWindow
      open={open}
      onClose={close}
      title="Edit availability"
      description="Tell people whether you are open to work and what kind."
      error={serverError}
      pending={form.formState.isSubmitting}
      onSubmit={form.handleSubmit(async (values) => {
        const result = await updateAvailability(
          clearSaved
            ? { ...values, dailyRateInr: "", monthlySalaryInr: "", noticePeriod: "", clear: [...PRIVATE_FIGURES] }
            : values,
        );
        settle(result, "Availability saved", () => {
          form.resetField("dailyRateInr");
          form.resetField("monthlySalaryInr");
          form.resetField("noticePeriod");
          setClearSaved(false);
        });
      })}
    >
      <Group title="Your status">
        <Pair>
          <Field label="Availability">
            <select className={selectClass} {...form.register("availabilityStatus")}>
              <option value="not_looking">Not looking</option>
              <option value="open_to_opportunities">Open to opportunities</option>
              <option value="open_to_jobs">Open to jobs</option>
              <option value="open_to_gigs">Open to gigs</option>
              <option value="available_immediately">Available immediately</option>
              <option value="engaged">Engaged</option>
              <option value="on_leave">On leave</option>
            </select>
          </Field>
          <Field label="Kind of work">
            <select className={selectClass} {...form.register("occupationMode")}>
              {WORK_KINDS.map((kind) => (
                <option key={kind.value} value={kind.value}>
                  {kind.label}
                </option>
              ))}
            </select>
          </Field>
        </Pair>
        <Pair>
          <Field label="City" optional error={errors.city && "Keep the city to 80 characters."}>
            <Input className={controlClass} placeholder="Pune" {...invalid(errors.city)} {...form.register("city")} />
          </Field>
          <Field
            label="Preferred roles"
            optional
            hint="Separate roles with commas."
            error={errors.preferredRoles && "Keep this to 240 characters."}
          >
            <Input className={controlClass} placeholder="Site engineer, Site supervisor" {...invalid(errors.preferredRoles)} {...form.register("preferredRoles")} />
          </Field>
        </Pair>
      </Group>

      <Group
        title="Private to you"
        icon={<Lock className="size-3.5 text-muted-foreground" aria-hidden />}
        description="Only you can see these. Leave a box empty to keep what you saved."
      >
        <Pair>
          <Field label="Daily rate (₹)" optional error={errors.dailyRateInr && "Enter whole rupees, digits only."}>
            <Input className={controlClass} inputMode="numeric" placeholder="1500" disabled={clearSaved} {...invalid(errors.dailyRateInr)} {...form.register("dailyRateInr")} />
          </Field>
          <Field label="Monthly salary (₹)" optional error={errors.monthlySalaryInr && "Enter whole rupees, digits only."}>
            <Input className={controlClass} inputMode="numeric" placeholder="45000" disabled={clearSaved} {...invalid(errors.monthlySalaryInr)} {...form.register("monthlySalaryInr")} />
          </Field>
        </Pair>
        <Pair>
          <Field label="Notice period" optional error={errors.noticePeriod && "Keep this to 80 characters."}>
            <Input className={controlClass} placeholder="30 days" disabled={clearSaved} {...invalid(errors.noticePeriod)} {...form.register("noticePeriod")} />
          </Field>
        </Pair>
        <CheckRow
          input={<input type="checkbox" checked={clearSaved} onChange={(event) => setClearSaved(event.target.checked)} />}
        >
          Delete my saved rates and notice period
        </CheckRow>
      </Group>
    </EditWindow>
  );
}

function ServiceDialog({ open, onClose, edit }: EntryWindowProps<ServiceFields>) {
  const { serverError, save, close } = useSaved(onClose);
  const form = useForm({
    resolver: zodResolver(profileServiceSchema),
    defaultValues: edit?.values ?? { name: "", description: "", locations: "", availabilityLabel: "" },
  });
  const errors = form.formState.errors;
  const description = useWatch({ control: form.control, name: "description" }) ?? "";
  return (
    <EditWindow
      open={open}
      onClose={close}
      title={edit ? "Edit service" : "Add a service"}
      description="Listed on your passport so people know what to ask you for. No quotes or payments happen here."
      error={serverError}
      pending={form.formState.isSubmitting}
      submitLabel={edit ? "Save changes" : "Add service"}
      onSubmit={form.handleSubmit(async (values) => {
        if (edit) await save(() => updateProfileService({ ...values, id: edit.id }), "Service updated", () => form.reset(values));
        else await save(() => addProfileService(values), "Service added", () => form.reset());
      })}
    >
      <Field label="Service" error={errors.name && "Enter the service, 2 to 160 characters."}>
        <Input className={controlClass} placeholder="False ceiling installation" {...invalid(errors.name)} {...form.register("name")} />
      </Field>
      <Field
        label="Description"
        optional
        count={{ used: description.length, max: 1000 }}
        error={errors.description && "Keep this to 1000 characters."}
      >
        <Textarea rows={4} placeholder="What the service covers and what you need from the client." {...invalid(errors.description)} {...form.register("description")} />
      </Field>
      <Pair>
        <Field label="Where you offer it" optional hint="Separate places with commas." error={errors.locations && "Keep this to 400 characters."}>
          <Input className={controlClass} placeholder="Pune, Pimpri-Chinchwad" {...invalid(errors.locations)} {...form.register("locations")} />
        </Field>
        <Field label="When you are available" optional error={errors.availabilityLabel && "Keep this to 80 characters."}>
          <Input className={controlClass} placeholder="Weekdays" {...invalid(errors.availabilityLabel)} {...form.register("availabilityLabel")} />
        </Field>
      </Pair>
    </EditWindow>
  );
}

function VerificationDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { serverError, settle, close } = useSaved(onClose);
  const { profile } = useSession();
  const verified = { identity: profile?.identityVerified, employment: profile?.employmentVerified, trade: profile?.tradeVerified };
  const first = CHECKS.find((check) => !verified[check.value])?.value;
  const form = useForm<z.infer<typeof verificationRequestSchema>>({
    resolver: zodResolver(verificationRequestSchema),
    defaultValues: { kind: first },
  });
  return (
    <EditWindow
      open={open}
      onClose={close}
      title="Request a check"
      description="A person from Tatva reviews your request. Nothing is marked verified until then, and you are notified of the result."
      error={serverError}
      pending={form.formState.isSubmitting}
      submitLabel="Send request"
      pendingLabel="Sending…"
      submitDisabled={!first}
      onSubmit={form.handleSubmit(async (values) => {
        settle(await requestVerification(values), "Request sent");
      })}
    >
      <fieldset className="min-w-0 space-y-2">
        <legend className="mb-2 text-sm font-medium text-foreground">What should we check?</legend>
        {CHECKS.map((check) => (
          <label
            key={check.value}
            className={cn(
              "flex items-start gap-3 rounded-lg border border-border bg-white p-3 transition-colors duration-150 has-[:checked]:border-brand has-[:checked]:bg-secondary has-[:focus-visible]:ring-[3px] has-[:focus-visible]:ring-ring/25 motion-reduce:transition-none",
              verified[check.value] ? "bg-surface-muted" : "cursor-pointer hover:border-border-strong",
            )}
          >
            <input
              type="radio"
              value={check.value}
              className="mt-0.5 size-4 shrink-0 accent-[var(--brand)]"
              {...form.register("kind")}
              disabled={verified[check.value]}
            />
            <span className="min-w-0">
              <span className="block text-sm font-medium text-foreground">{check.label}</span>
              <span className="mt-0.5 block text-xs leading-5 text-muted-foreground">
                {verified[check.value] ? "Already verified. Nothing to request." : check.line}
              </span>
            </span>
          </label>
        ))}
      </fieldset>
      <p className="text-sm leading-6 text-muted-foreground">
        The reviewer reads your passport, so bring your name, roles and trade up to date first. Files in your private documents are not sent
        with the request.
      </p>
    </EditWindow>
  );
}

type UploadState = { pending: boolean; saved: boolean; error: string | null; preview: string | null };
const IDLE_UPLOAD: UploadState = { pending: false, saved: false, error: null, preview: null };

/** A file input that looks like an outline button. The label makes the whole pill clickable. */
function FilePicker({
  label,
  pending,
  onFile,
}: {
  label: string;
  pending: boolean;
  onFile: (file: File) => void;
}) {
  return (
    <label
      className={cn(
        buttonVariants({ variant: "outline" }),
        "h-11 cursor-pointer has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring has-[:focus-visible]:ring-offset-2 sm:h-10",
        pending && "pointer-events-none opacity-50",
      )}
    >
      {pending ? "Uploading…" : label}
      <input
        type="file"
        className="sr-only"
        accept={IMAGE_ACCEPT}
        disabled={pending}
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = "";
          if (file) onFile(file);
        }}
      />
    </label>
  );
}

function UploadNote({ state, savedText }: { state: UploadState; savedText: string }) {
  if (state.error) {
    return (
      <p className="mt-1.5 text-xs leading-5 text-destructive" role="alert">
        {state.error}
      </p>
    );
  }
  if (state.saved) {
    return (
      <p className="mt-1.5 text-xs leading-5 text-success" role="status">
        {savedText}
      </p>
    );
  }
  return null;
}

function PhotoDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const router = useRouter();
  const { profile } = useSession();
  const [avatar, setAvatar] = useState<UploadState>(IDLE_UPLOAD);
  const [cover, setCover] = useState<UploadState>(IDLE_UPLOAD);
  async function upload(kind: "avatar" | "cover", file: File) {
    const set = kind === "avatar" ? setAvatar : setCover;
    set((current) => ({ ...current, pending: true, saved: false, error: null }));
    const data = new FormData();
    data.set("file", file);
    data.set("kind", kind);
    const result = await uploadPublicMedia(data);
    if (!result.ok) {
      set((current) => ({ ...current, pending: false, error: result.error }));
      return;
    }
    set({ pending: false, saved: true, error: null, preview: URL.createObjectURL(file) });
    toast.success(kind === "avatar" ? "Photo saved" : "Cover saved");
    router.refresh();
  }
  const close = () => {
    setAvatar(IDLE_UPLOAD);
    setCover(IDLE_UPLOAD);
    onClose();
  };
  const hasPhoto = Boolean(avatar.preview || profile?.avatarPath);
  const hasCover = Boolean(cover.preview || profile?.coverPath);
  return (
    <EditWindow
      open={open}
      onClose={close}
      title="Photo and cover"
      description={`${IMAGE_RULE} each.`}
      footer={
        <Button type="button" className={footerButtonClass} disabled={avatar.pending || cover.pending} onClick={close}>
          Done
        </Button>
      }
    >
      <Group title="Your photo">
        <div className="flex items-center gap-4">
          {avatar.preview ? (
            // eslint-disable-next-line @next/next/no-img-element -- local preview of the file just uploaded
            <img src={avatar.preview} alt="" className="size-20 shrink-0 rounded-full object-cover ring-1 ring-border" />
          ) : (
            <InitialsAvatar
              initials={initialsFromName(profile?.fullName ?? "")}
              hue={hueFromId(profile?.id ?? "")}
              size={80}
              src={profile?.avatarPath}
              className="ring-1 ring-border"
            />
          )}
          <div className="min-w-0">
            <FilePicker label={hasPhoto ? "Replace photo" : "Choose a photo"} pending={avatar.pending} onFile={(file) => void upload("avatar", file)} />
            <UploadNote state={avatar} savedText="Photo saved." />
          </div>
        </div>
        <p className="text-xs leading-5 text-muted-foreground">Use a clear photo of your own face. It appears on your public passport.</p>
      </Group>
      <Group title="Your cover">
        {cover.preview ? (
          // eslint-disable-next-line @next/next/no-img-element -- local preview of the file just uploaded
          <img src={cover.preview} alt="" className="h-24 w-full rounded-lg border border-border object-cover sm:h-28" />
        ) : (
          <CoverBand tone="office" src={profile?.coverPath} className="h-24 rounded-lg border border-border sm:h-28" />
        )}
        <div>
          <FilePicker label={hasCover ? "Replace cover" : "Choose a cover"} pending={cover.pending} onFile={(file) => void upload("cover", file)} />
          <UploadNote state={cover} savedText="Cover saved." />
        </div>
        <p className="text-xs leading-5 text-muted-foreground">A wide picture that sits behind your name on your passport.</p>
      </Group>
    </EditWindow>
  );
}

type WorkPhotoForm = z.input<typeof portfolioItemSchema>;

/** The work photo window. Editing keeps the photo and changes the words around it. */
function EvidenceDialog({
  open,
  onClose,
  edit,
}: {
  open: boolean;
  onClose: () => void;
  edit?: EntryEdit<WorkPhotoFields> & { imageUrl: string };
}) {
  const { serverError, setServerError, save, close } = useSaved(onClose);
  const [photo, setPhoto] = useState<UploadState>(IDLE_UPLOAD);
  const form = useForm<WorkPhotoForm>({
    // An edit has no new upload, so only the caption, type of work and location are checked.
    resolver: edit ? (zodResolver(workPhotoDetailsSchema) as unknown as Resolver<WorkPhotoForm>) : zodResolver(portfolioItemSchema),
    defaultValues: { imageUrl: "", caption: "", workCategory: "", location: "", ...edit?.values },
  });
  const errors = form.formState.errors;
  async function upload(file: File) {
    setServerError(null);
    setPhoto((current) => ({ ...current, pending: true, error: null }));
    const data = new FormData();
    data.set("file", file);
    data.set("kind", "portfolio");
    const uploaded = await uploadPublicMedia(data);
    if (!uploaded.ok) {
      setPhoto((current) => ({ ...current, pending: false, error: uploaded.error }));
      return;
    }
    form.setValue("imageUrl", uploaded.id ?? "");
    setPhoto(
      uploaded.id
        ? { pending: false, saved: true, error: null, preview: URL.createObjectURL(file) }
        : { ...IDLE_UPLOAD, error: "The upload did not finish. Try again." },
    );
  }
  return (
    <EditWindow
      open={open}
      onClose={close}
      title={edit ? "Edit work photo" : "Add a work photo"}
      description="Shown as work you say you did. Nobody has checked it."
      error={serverError}
      pending={form.formState.isSubmitting}
      submitLabel={edit ? "Save changes" : "Add photo"}
      submitDisabled={edit ? false : photo.pending || !photo.saved}
      onSubmit={form.handleSubmit(async (values) => {
        if (edit) {
          const details = { caption: values.caption, workCategory: values.workCategory, location: values.location };
          await save(() => updatePortfolioItem({ ...details, id: edit.id }), "Work photo updated", () =>
            form.reset({ imageUrl: "", ...details }),
          );
          return;
        }
        await save(() => addPortfolioItem(values), "Work photo added", () => {
          form.reset();
          setPhoto(IDLE_UPLOAD);
        });
      })}
    >
      {edit ? (
        <div>
          <p className="mb-1.5 text-sm font-medium text-foreground">Photo</p>
          <div className="flex items-center gap-3.5">
            <PhotoFrame
              src={edit.imageUrl}
              alt="The photo on this entry"
              className="size-20 shrink-0 rounded-lg border border-border"
            />
            <p className="min-w-0 text-xs leading-5 text-muted-foreground">
              The photo stays as it is. To show a different one, remove this entry and add the new photo.
            </p>
          </div>
        </div>
      ) : (
        <div>
          <p className="mb-1.5 text-sm font-medium text-foreground">Photo</p>
          <div className="flex items-center gap-3.5">
            {photo.preview ? (
              // eslint-disable-next-line @next/next/no-img-element -- local preview of the file just uploaded
              <img src={photo.preview} alt="" className="size-20 shrink-0 rounded-lg border border-border object-cover" />
            ) : null}
            <FilePicker label={photo.saved ? "Replace photo" : "Choose a photo"} pending={photo.pending} onFile={(file) => void upload(file)} />
          </div>
          <UploadNote state={photo} savedText="Photo uploaded. Use the button below to add it to your passport." />
          <p className="mt-1.5 text-xs leading-5 text-muted-foreground">{IMAGE_RULE}.</p>
        </div>
      )}
      <Field label="Caption" optional error={errors.caption && "Keep the caption to 160 characters."}>
        <Input className={controlClass} placeholder="Wardrobe shutters fitted, 3 BHK flat" {...invalid(errors.caption)} {...form.register("caption")} />
      </Field>
      <Pair>
        <Field label="Type of work" optional error={errors.workCategory && "Keep this to 80 characters."}>
          <Input className={controlClass} placeholder="Carpentry" {...invalid(errors.workCategory)} {...form.register("workCategory")} />
        </Field>
        <Field label="Location" optional error={errors.location && "Keep the location to 80 characters."}>
          <Input className={controlClass} placeholder="Pune" {...invalid(errors.location)} {...form.register("location")} />
        </Field>
      </Pair>
    </EditWindow>
  );
}

function SkillFactDialog({ open, onClose, edit }: EntryWindowProps<SkillFactFields>) {
  const { serverError, save, close } = useSaved(onClose);
  const form = useForm({
    resolver: zodResolver(skillFactSchema),
    defaultValues: edit?.values ?? { skillName: "", yearsExperience: "", tools: "", proficiency: "" },
  });
  const errors = form.formState.errors;
  return (
    <EditWindow
      open={open}
      onClose={close}
      title={edit ? "Edit site skill" : "Add a site skill"}
      description="Shown as stated by you. The count of checked projects stays at zero until a person from Tatva confirms them."
      error={serverError}
      pending={form.formState.isSubmitting}
      submitLabel={edit ? "Save changes" : "Add skill"}
      onSubmit={form.handleSubmit(async (values) => {
        if (edit) await save(() => updateSkillFact({ ...values, id: edit.id }), "Site skill updated", () => form.reset(values));
        else await save(() => addSkillFact(values), "Site skill added", () => form.reset());
      })}
    >
      <Pair>
        <Field label="Skill" error={errors.skillName && "Enter the skill, 2 to 80 characters."}>
          <Input className={controlClass} placeholder="Tile laying" {...invalid(errors.skillName)} {...form.register("skillName")} />
        </Field>
        <Field label="Years of experience" optional error={errors.yearsExperience && "Enter a number of years."}>
          <Input className={controlClass} inputMode="numeric" placeholder="6" {...invalid(errors.yearsExperience)} {...form.register("yearsExperience")} />
        </Field>
      </Pair>
      <Pair>
        <Field label="Tools you use" optional hint="Separate tools with commas." error={errors.tools && "Keep this to 240 characters."}>
          <Input className={controlClass} placeholder="Tile cutter, spirit level" {...invalid(errors.tools)} {...form.register("tools")} />
        </Field>
        <Field label="Level" optional error={errors.proficiency && "Keep this to 80 characters."}>
          <Input className={controlClass} placeholder="Works without supervision" {...invalid(errors.proficiency)} {...form.register("proficiency")} />
        </Field>
      </Pair>
    </EditWindow>
  );
}
