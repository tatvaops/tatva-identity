"use client";

import { useState } from "react";
import { Check, ContactRound } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useFeature } from "@/components/providers/feature-flags-provider";
import { isDemoRecordId } from "@/lib/domain/demo";
import { buildVCard, vCardFileName } from "@/lib/domain/profile-vcard";
import { personPublicHref } from "@/lib/domain/identiti-routes";
import { cn } from "@/lib/utils";
import type { PublicProfile } from "@/lib/types/identity";

export type ProfileVCardContact = Pick<
  PublicProfile,
  "fullName" | "handle" | "occupationMode" | "headline" | "city" | "state" | "country" | "website"
> & {
  /** The profile id. Callers pass the whole profile, so it is there; demonstration records get no card. */
  id?: PublicProfile["id"];
};

/**
 * Whether "Save contact" is offered for this profile. A demonstration record is not a person
 * anyone can reach, and a contact card leaves the site without the page's Demo label, so it
 * would land in an address book as a real contact. Those profiles offer no card.
 */
export function offersVCard(contact: Pick<ProfileVCardContact, "id">): boolean {
  return !isDemoRecordId(contact.id);
}

/**
 * Feature: profile-vcard-download.
 * Downloads a .vcf contact card built only from fields already public on the profile
 * (name, headline, organisation, city, profile link, website). Never email or phone.
 * Not offered for demonstration records (see offersVCard).
 */
export function ProfileVCardButton({
  contact,
  organisationName,
  variant = "outline",
  size = "sm",
  className,
  label = "Save contact",
}: {
  contact: ProfileVCardContact;
  organisationName?: string | null;
  variant?: "outline" | "secondary" | "ghost";
  size?: "sm" | "default";
  className?: string;
  label?: string;
}) {
  const enabled = useFeature("profile-vcard-download");
  const [saved, setSaved] = useState(false);

  function download() {
    const profileUrl = `${window.location.origin}${personPublicHref(contact.handle, contact.occupationMode)}`;
    const card = buildVCard({
      fullName: contact.fullName,
      headline: contact.headline,
      organisation: organisationName,
      city: contact.city,
      state: contact.state,
      country: contact.city || contact.state ? contact.country : null,
      profileUrl,
      website: contact.website,
    });
    const blob = new Blob([card], { type: "text/vcard;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = vCardFileName(contact.fullName);
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    setSaved(true);
    window.setTimeout(() => setSaved(false), 2400);
    toast.success("Contact card downloaded", { description: "Open the .vcf file to add it to your contacts." });
  }

  if (!enabled || !offersVCard(contact)) return null;
  return (
    <Button
      type="button"
      variant={variant}
      size={size}
      className={cn("gap-1.5", className)}
      onClick={download}
    >
      {saved ? <Check aria-hidden /> : <ContactRound aria-hidden />}
      <span>{label}</span>
      <span className="sr-only"> for {contact.fullName} (.vcf contact card)</span>
    </Button>
  );
}
