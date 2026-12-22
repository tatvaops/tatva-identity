import Link from "next/link";
import { Link2Off } from "lucide-react";
import { Button } from "@/components/ui/button";
import { StatusPage } from "@/components/ui/status-page";
import { CONFIRMATION_LINK_DAYS } from "@/lib/domain/work-confirmation";

/**
 * A /confirm link that cannot be used: confirmations are switched off, or the
 * address is not a link at all. Without this file the site-wide 404 would draw
 * its own header and footer inside the confirmation layout.
 */
export default function ConfirmNotFound() {
  return (
    <StatusPage
      icon={Link2Off}
      title="This link does not work"
      description={`Ask the person who sent it for a new one. Links are private, work once and last ${CONFIRMATION_LINK_DAYS} days.`}
      actions={
        <Button asChild className="h-11 sm:h-10">
          <Link href="/">Go to IDENTITI</Link>
        </Button>
      }
    />
  );
}
