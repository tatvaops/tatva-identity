import Link from "next/link";
import { LogIn } from "lucide-react";
import { Button } from "@/components/ui/button";
import { personMessageHref } from "@/lib/domain/identiti-routes";

/**
 * Signed-out visitors get one sign-in call to action for every gated action
 * (message, connect, follow) instead of three near-identical "Sign in to ..." buttons.
 * It returns them to this profile, where the full action row is available.
 */
export function ProfileSignInCta({ profileId, returnTo }: { profileId: string; returnTo: string }) {
  return (
    <Button asChild className="col-span-2 sm:col-span-1">
      <Link href={personMessageHref(profileId, false, returnTo)}>
        <LogIn aria-hidden />
        Sign in to message or connect
        <span className="sr-only"> with or follow this person</span>
      </Link>
    </Button>
  );
}
