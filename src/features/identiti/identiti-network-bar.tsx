"use client";

import Link from "next/link";
import { MessageCircle, MoreHorizontal } from "lucide-react";
import { ConnectionButton, FollowButton } from "@/components/identity/network-buttons";
import { SaveButton } from "@/components/identity/save-button";
import { BlockPersonButton, MutePersonButton, RemoveConnectionButton, ReportEntityButton } from "@/components/identity/safety-actions";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { personMessageHref, personPublicHref } from "@/lib/domain/identiti-routes";
import type { PublicProfile } from "@/lib/types/identity";

/**
 * Connect / follow / message row for person passports. Renders a fragment so the parent
 * ActionRow controls layout: on phones Message spans the full width as the primary action.
 */
export function IdentitiNetworkBar({
  profile,
  connectionState,
  following,
  signedIn,
  isOwner,
  saved = false,
  blocked = false,
  muted = false,
}: {
  profile: PublicProfile;
  connectionState: "connect" | "pending" | "incoming" | "connected";
  following: boolean;
  signedIn: boolean;
  isOwner: boolean;
  saved?: boolean;
  blocked?: boolean;
  muted?: boolean;
}) {
  if (isOwner) {
    return null;
  }

  const publicHref = personPublicHref(profile.handle, profile.occupationMode);
  const messageHref = personMessageHref(profile.id, signedIn, publicHref);

  return (
    <>
      <Button asChild className="col-span-2 sm:col-span-1">
        <Link href={messageHref}>
          <MessageCircle aria-hidden />
          {signedIn ? "Message" : "Sign in to message"}
        </Link>
      </Button>
      <ConnectionButton profileId={profile.id} initialState={connectionState} returnTo={publicHref} />
      <FollowButton personId={profile.id} following={following} returnTo={publicHref} />
      {signedIn ? (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="outline" size="icon" aria-label="More profile actions" className="sm:size-9">
              <MoreHorizontal />
              <span className="sm:hidden">More</span>
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-52">
            <DropdownMenuLabel className="type-micro">Profile actions</DropdownMenuLabel>
            <div className="px-1 py-1">
              <SaveButton kind="profile" id={profile.id} saved={saved} className="w-full justify-start" />
            </div>
            <DropdownMenuSeparator />
            {connectionState === "connected" ? (
              <div className="px-1 py-1">
                <RemoveConnectionButton personId={profile.id} name={profile.fullName} />
              </div>
            ) : null}
            <div className="px-1 py-1">
              <MutePersonButton personId={profile.id} muted={muted} />
            </div>
            <div className="px-1 py-1">
              <BlockPersonButton personId={profile.id} blocked={blocked} />
            </div>
            <div className="px-1 py-1">
              <ReportEntityButton entityKind="profile" entityId={profile.id} />
            </div>
          </DropdownMenuContent>
        </DropdownMenu>
      ) : null}
    </>
  );
}
