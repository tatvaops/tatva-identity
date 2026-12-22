"use client";

import { MoreHorizontal } from "lucide-react";
import { FollowButton } from "@/components/identity/network-buttons";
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
import { cn } from "@/lib/utils";

/**
 * The quieter person actions behind one "More" button (signed-in visitors only): follow,
 * save, remove connection, mute, block and report. The same controls as the profile
 * network bar's menu, plus Follow, so the visible row keeps to Message, Connect and Share.
 */
export function PersonPassportMore({
  profileId,
  name,
  connectionState,
  following = false,
  saved = false,
  muted = false,
  blocked = false,
  returnTo,
  className,
}: Readonly<{
  profileId: string;
  name: string;
  connectionState: "connect" | "pending" | "incoming" | "connected";
  following?: boolean;
  saved?: boolean;
  muted?: boolean;
  blocked?: boolean;
  /** Where sign-in returns to, for the follow control. */
  returnTo: string;
  className?: string;
}>) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="outline"
          size="icon"
          aria-label={`More actions for ${name}`}
          className={cn("size-11 sm:size-9", className)}
        >
          <MoreHorizontal aria-hidden />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56">
        <DropdownMenuLabel className="type-micro">Profile actions</DropdownMenuLabel>
        {blocked ? null : (
          <div className="px-1 py-1">
            <FollowButton personId={profileId} following={following} returnTo={returnTo} className="w-full justify-start" />
          </div>
        )}
        <div className="px-1 py-1">
          <SaveButton kind="profile" id={profileId} saved={saved} className="w-full justify-start" />
        </div>
        <DropdownMenuSeparator />
        {connectionState === "connected" ? (
          <div className="px-1 py-1">
            <RemoveConnectionButton personId={profileId} name={name} />
          </div>
        ) : null}
        <div className="px-1 py-1">
          <MutePersonButton personId={profileId} muted={muted} />
        </div>
        <div className="px-1 py-1">
          <BlockPersonButton personId={profileId} blocked={blocked} />
        </div>
        <div className="px-1 py-1">
          <ReportEntityButton entityKind="profile" entityId={profileId} />
        </div>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
