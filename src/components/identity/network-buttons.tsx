"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { UserPlus, UserCheck, Clock } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ConfirmAction } from "@/components/ui/confirm-dialog";
import { useSession } from "@/components/providers/session-provider";
import { useViewerConnections } from "@/components/providers/viewer-connections-provider";
import { requestConnection, toggleFollowOrganisation, toggleFollowPerson, withdrawConnection } from "@/lib/actions/network";

export function ConnectionButton({
  profileId,
  initialState,
  size = "default",
  returnTo = "/people",
  variant = "default",
  className,
}: {
  profileId: string;
  /** Leave out to use what the page shell knows about the signed-in person's connections. */
  initialState?: "connect" | "pending" | "incoming" | "connected";
  size?: "default" | "sm";
  returnTo?: string;
  /** The Connect button's fill: "outline" beside a primary action such as Message. Other states keep their own look. */
  variant?: "default" | "outline";
  className?: string;
}) {
  const { userId } = useSession();
  const known = useViewerConnections()[profileId];
  const state = initialState ?? known ?? "connect";
  const router = useRouter();
  const [pending, start] = useTransition();

  if (!userId) {
    if (size === "sm") return null;
    return (
      <Button size={size} variant="outline" className={className} asChild>
        <Link href={`/auth/sign-in?next=${encodeURIComponent(returnTo)}`}>Sign in to connect</Link>
      </Button>
    );
  }
  if (userId === profileId) return null;

  if (state === "connected") {
    return (
      <Button size={size} variant="secondary" disabled className={className}>
        <UserCheck /> Connected
      </Button>
    );
  }
  if (state === "incoming") {
    return (
      <Button size={size} variant="outline" className={className} asChild>
        <Link href="/network?tab=pending">Respond</Link>
      </Button>
    );
  }
  if (state === "pending") {
    return (
      <ConfirmAction
        title="Withdraw your connection request?"
        body="It leaves their requests. You can send a new one later."
        confirmLabel="Withdraw request"
        cancelLabel="Keep request"
        successToast="Request withdrawn"
        onConfirm={async () => {
          const result = await withdrawConnection(profileId);
          if (!result.ok) return result.error;
          router.refresh();
        }}
      >
        <Button size={size} variant="outline" className={className}>
          <Clock /> Withdraw
        </Button>
      </ConfirmAction>
    );
  }

  return (
    <Button
      size={size}
      variant={variant}
      className={className}
      disabled={pending}
      onClick={() =>
        start(async () => {
          const result = await requestConnection(profileId);
          if (!result.ok) {
            // A toast, so a long message never overflows a narrow row.
            toast.error(result.error);
            return;
          }
          router.refresh();
        })
      }
    >
      <UserPlus /> Connect
    </Button>
  );
}

export function FollowButton({
  personId,
  organisationId,
  following = false,
  size = "default",
  returnTo = "/people",
  className,
}: {
  personId?: string;
  organisationId?: string;
  following?: boolean;
  size?: "default" | "sm";
  returnTo?: string;
  className?: string;
}) {
  const { userId } = useSession();
  const router = useRouter();
  const [pending, start] = useTransition();

  if (!userId) {
    return (
      <Button size={size} variant="outline" className={className} asChild>
        <Link href={`/auth/sign-in?next=${encodeURIComponent(returnTo)}`}>Sign in to follow</Link>
      </Button>
    );
  }
  if (personId && userId === personId) return null;

  return (
    <Button
      size={size}
      variant={following ? "secondary" : "outline"}
      className={className}
      disabled={pending}
      onClick={() =>
        start(async () => {
          const result = personId
            ? await toggleFollowPerson(personId, following)
            : organisationId
              ? await toggleFollowOrganisation(organisationId, following)
              : { ok: false as const, error: "Missing target" };
          if (result.ok) router.refresh();
        })
      }
    >
      {following ? "Following" : "Follow"}
    </Button>
  );
}
