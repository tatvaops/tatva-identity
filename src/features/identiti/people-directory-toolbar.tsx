"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { MapPin, Wrench } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useSession } from "@/components/providers/session-provider";
import { DirectoryToolbar } from "@/features/identiti/directory-kit";
import { passportStartLink } from "@/features/identiti/directory-shared";
import { PEOPLE_AVAILABILITY_OPTIONS } from "@/features/identiti/people-directory-options";
import { cn } from "@/lib/utils";

export type PeopleToolbarValues = {
  query?: string;
  skill?: string;
  city?: string;
  availability?: string;
};

/**
 * Filters of a people directory on the shared DirectoryToolbar: name search,
 * skill or trade, city and availability. URL parameters: q, skill, city and
 * availability.
 */
export function PeopleDirectoryToolbar({
  path,
  values,
  skillLabel = "Skill or trade",
  searchPlaceholder = "Name or headline",
  className,
}: Readonly<{
  path: string;
  values: PeopleToolbarValues;
  skillLabel?: string;
  searchPlaceholder?: string;
  className?: string;
}>) {
  return (
    <DirectoryToolbar
      path={path}
      label="Search this directory"
      className={className}
      search={{ name: "q", label: "Name or headline", value: values.query, placeholder: searchPlaceholder }}
      texts={[
        { name: "skill", label: skillLabel, value: values.skill, placeholder: skillLabel, icon: <Wrench /> },
        { name: "city", label: "City", value: values.city, placeholder: "City", icon: <MapPin /> },
      ]}
      selects={[
        {
          name: "availability",
          label: "Availability",
          value: values.availability,
          anyLabel: "Any availability",
          options: PEOPLE_AVAILABILITY_OPTIONS,
        },
      ]}
    />
  );
}

/**
 * Where this viewer starts or opens a passport, by the rule the header and the jobs boards share
 * (passportStartLink): "Build your passport" through sign-in to onboarding for a visitor, onboarding
 * for a member with no passport yet, and "Open your passport" for a member who has one.
 */
function usePassportStart() {
  const { userId, profile } = useSession();
  return passportStartLink({ signedIn: Boolean(userId), hasProfile: Boolean(profile) });
}

/** The one primary action of a people directory (and of the trust page). */
export function PeopleDirectoryCta({ className }: Readonly<{ className?: string }>) {
  const start = usePassportStart();
  return (
    <Button className={cn("h-11 sm:h-10", className)} asChild>
      <Link href={start.href}>{start.label}</Link>
    </Button>
  );
}

/**
 * The same action as a text link, for an empty directory: never a second name for the button above it.
 * `children` follow the label, such as an arrow icon.
 */
export function PeopleDirectoryStartLink({ className, children }: Readonly<{ className?: string; children?: ReactNode }>) {
  const start = usePassportStart();
  return (
    <Link href={start.href} className={className}>
      {start.label}
      {children}
    </Link>
  );
}
