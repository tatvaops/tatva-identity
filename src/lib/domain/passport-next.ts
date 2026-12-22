import { passportEditHref, passportItemHref } from "@/lib/domain/passport-links";
import { isNamedProfile } from "@/lib/domain/unnamed-profile";
import type { PublicProfile } from "@/lib/types/identity";

export type PassportNextStep = {
  id: string;
  label: string;
  detail: string;
  href: string;
};

/** Incomplete passport parts, each linked to the editor that can fill it. */
export function passportNextSteps(
  components: readonly { id: string; label: string; complete: boolean; detail: string }[],
): PassportNextStep[] {
  return components
    .filter((item) => !item.complete)
    .map((item) => ({
      id: item.id,
      label: item.label,
      detail: item.detail,
      href: passportItemHref(item),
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
  const named = isNamedProfile(input.profile.fullName);
  const actions: PassportNextAction[] = [];
  if (!named || !input.profile.avatarPath) {
    actions.push({
      id: "identity",
      title: named ? "Add a photograph" : input.profile.avatarPath ? "Add your name" : "Add your name and photograph",
      href: passportEditHref(named ? "photo" : "about"),
      why: "People recognise a passport by the name and photo on it.",
    });
  }
  if (!input.profile.headline) {
    actions.push({
      id: "headline",
      title: "Say what you do",
      href: passportEditHref("about"),
      why: "The headline is the first line under your name.",
    });
  }
  if (!input.profile.city) {
    actions.push({
      id: "location",
      title: "Add a work city",
      href: passportEditHref("availability"),
      why: "Roles and gigs can be filtered by where you work.",
    });
  }
  if (input.experienceCount === 0) {
    actions.push({
      id: "employment",
      title: "Add a role",
      href: passportEditHref("experience"),
      why: "Experience is what an organisation reads before a conversation.",
    });
  }
  if (input.skillCount === 0) {
    actions.push({
      id: "skills",
      title: "List a skill",
      href: passportEditHref("skill"),
      why: "Open roles can show skills you also list. That overlap is not a score.",
    });
  }
  if (input.projectCount === 0) {
    actions.push({
      id: "projects",
      title: "Opt in to a project",
      href: passportEditHref("project"),
      why: "Projects you opt into are the public proof on your passport.",
    });
  }
  if (input.credentialCount === 0) {
    actions.push({
      id: "credentials",
      title: "Add a public credential",
      href: passportEditHref("certification"),
      why: "A licence or certificate stays labelled as what you submitted.",
    });
  }
  if (actions.length < 4 && input.educationCount === 0) {
    actions.push({
      id: "education",
      title: "Add training",
      href: passportEditHref("education"),
      why: "Education is optional. Add it when you want it on the passport.",
    });
  }
  return actions.slice(0, 4);
}
