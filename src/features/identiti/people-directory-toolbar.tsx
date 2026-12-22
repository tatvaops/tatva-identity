"use client";

import Link from "next/link";
import { MapPin, Wrench } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useSession } from "@/components/providers/session-provider";
import { DirectoryToolbar } from "@/features/identiti/directory-kit";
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

/** The one primary action of a people directory. Signed-in members go to their own passport. */
export function PeopleDirectoryCta({ className }: Readonly<{ className?: string }>) {
  const { userId } = useSession();
  return (
    <Button className={cn("h-11 sm:h-10", className)} asChild>
      <Link href={userId ? "/passport" : "/auth/sign-in"}>{userId ? "Open your passport" : "Create your passport"}</Link>
    </Button>
  );
}
