import type { PublicProfile } from "@/lib/types/identity";

const SECTION_HREF: Record<string, string> = {
  identity: "/passport?section=identity",
  headline: "/passport?section=identity",
  location: "/passport?section=identity",
  employment: "/passport?section=employment",
  skills: "/passport?section=skills",
  projects: "/passport?section=projects",
  credentials: "/passport?section=credentials",
  education: "/passport?section=education",
  references: "/passport?section=references",
};

export type PassportNextStep = {
  id: string;
  label: string;
  detail: string;
  href: string;
};

/** Incomplete passport parts, each linked to the editor section that can fill it. */
export function passportNextSteps(
  components: readonly { id: string; label: string; complete: boolean; detail: string }[],
): PassportNextStep[] {
  return components
    .filter((item) => !item.complete)
    .map((item) => ({
      id: item.id,
      label: item.label,
      detail: item.detail,
      href: SECTION_HREF[item.id] ?? "/passport",
    }));
}

export type PassportNextAction = {
  id: string;
  title: string;
  href: string;
  why: string;
};

/** Up to four concrete edits, in the order a new passport should be filled. */
export function passportNextActions(input: {
  profile: Pick<PublicProfile, "fullName" | "avatarPath" | "headline" | "city">;
  skillCount: number;
  projectCount: number;
  experienceCount: number;
  credentialCount: number;
  educationCount: number;
}): PassportNextAction[] {
  const named = Boolean(input.profile.fullName.trim() && input.profile.fullName !== "New professional");
  const actions: PassportNextAction[] = [];
  if (!named || !input.profile.avatarPath) {
    actions.push({
      id: "identity",
      title: "Add your name and photograph",
      href: "/passport?section=identity",
      why: "People recognise a passport by the name and photo on it.",
    });
  }
  if (!input.profile.headline) {
    actions.push({
      id: "headline",
      title: "Say what you do",
      href: "/passport?section=identity",
      why: "The headline is the first line under your name.",
    });
  }
  if (!input.profile.city) {
    actions.push({
      id: "location",
      title: "Add a work city",
      href: "/passport?section=identity",
      why: "Roles and gigs can be filtered by where you work.",
    });
  }
  if (input.experienceCount === 0) {
    actions.push({
      id: "employment",
      title: "Add a role",
      href: "/passport?section=employment",
      why: "Experience is what an organisation reads before a conversation.",
    });
  }
  if (input.skillCount === 0) {
    actions.push({
      id: "skills",
      title: "List a skill",
      href: "/passport?section=skills",
      why: "Open roles can show skills you also list. That overlap is not a score.",
    });
  }
  if (input.projectCount === 0) {
    actions.push({
      id: "projects",
      title: "Opt in to a project",
      href: "/passport?section=projects",
      why: "Projects you opt into are the public proof on your passport.",
    });
  }
  if (input.credentialCount === 0) {
    actions.push({
      id: "credentials",
      title: "Add a public credential",
      href: "/passport?section=credentials",
      why: "A licence or certificate stays labelled as what you submitted.",
    });
  }
  if (actions.length < 4 && input.educationCount === 0) {
    actions.push({
      id: "education",
      title: "Add training",
      href: "/passport?section=education",
      why: "Education is optional. Add it when you want it on the passport.",
    });
  }
  return actions.slice(0, 4);
}
