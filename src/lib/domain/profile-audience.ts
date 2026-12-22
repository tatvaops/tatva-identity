import { audienceAllows, applyProfilePrivacy, type ViewerRelation } from "@/lib/domain/visibility";
import type { PublicProfile, VisibilityAudience } from "@/lib/types/identity";

/**
 * "View as" preview for the profile owner. Uses the same privacy rules the
 * public profile route applies, so the preview cannot drift from reality.
 */

export type PreviewAudience = "public" | "connections" | "recruiters";

export const PREVIEW_AUDIENCES: { id: PreviewAudience; label: string; hint: string }[] = [
  { id: "public", label: "Public", hint: "Anyone with the link, signed in or not." },
  { id: "connections", label: "Connections", hint: "People you have connected with." },
  { id: "recruiters", label: "Recruiters", hint: "Verified recruiters who are not connected to you." },
];

export function viewerForAudience(audience: PreviewAudience): ViewerRelation {
  return {
    isOwner: false,
    isConnected: audience === "connections",
    isRecruiter: audience === "recruiters",
  };
}

export type AudienceRow = {
  id: "about" | "location" | "availability" | "experience" | "projects" | "activity";
  label: string;
  visible: boolean;
  /** Who this field is currently shared with, in plain words. */
  setting: string;
};

const AUDIENCE_WORDS: Record<VisibilityAudience | "none", string> = {
  public: "Everyone",
  connections: "Connections only",
  recruiters: "Recruiters and connections",
  private: "Only you",
  none: "Only you",
};

function settingWords(value: string | null | undefined): string {
  return AUDIENCE_WORDS[(value || "public") as VisibilityAudience | "none"] ?? "Everyone";
}

export function audienceRows(profile: PublicProfile, audience: PreviewAudience): AudienceRow[] {
  const viewer = viewerForAudience(audience);
  return [
    { id: "about", label: "About", visible: audienceAllows(profile.aboutVisibleTo, viewer), setting: settingWords(profile.aboutVisibleTo) },
    { id: "location", label: "Location", visible: audienceAllows(profile.locationVisibleTo, viewer), setting: settingWords(profile.locationVisibleTo) },
    {
      id: "availability",
      label: "Availability and preferred roles",
      visible: audienceAllows(profile.availabilityVisibleTo, viewer),
      setting: settingWords(profile.availabilityVisibleTo),
    },
    { id: "experience", label: "Work history", visible: audienceAllows(profile.experienceVisibleTo, viewer), setting: settingWords(profile.experienceVisibleTo) },
    { id: "projects", label: "Projects", visible: audienceAllows(profile.projectsVisibleTo, viewer), setting: settingWords(profile.projectsVisibleTo) },
    { id: "activity", label: "Posts and activity", visible: audienceAllows(profile.activityVisibleTo, viewer), setting: settingWords(profile.activityVisibleTo) },
  ];
}

/** The profile exactly as this audience receives it from the server. */
export function profileForAudience(profile: PublicProfile, audience: PreviewAudience): PublicProfile {
  return applyProfilePrivacy(profile, viewerForAudience(audience));
}
