"use client";

import { X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ConfirmAction } from "@/components/ui/confirm-dialog";
import { closeEnquiry } from "@/lib/actions/enquiries";
import { cn } from "@/lib/utils";

/** "Close request", with a confirmation: a closed request cannot be reopened. Either person may close it. */
export function EnquiryCloseButton({
  enquiryId,
  otherName,
  className,
}: Readonly<{ enquiryId: string; otherName: string; className?: string }>) {
  return (
    <ConfirmAction
      title="Close this request?"
      body={`${otherName} is told it is closed. The conversation stays, and a closed request cannot be reopened.`}
      confirmLabel="Close request"
      pendingLabel="Closing…"
      successToast="Request closed"
      refreshOnSuccess
      onConfirm={async () => {
        const result = await closeEnquiry(enquiryId);
        return result.ok ? null : result.error;
      }}
    >
      <Button type="button" variant="outline" size="touch" className={cn("gap-1.5", className)}>
        <X aria-hidden />
        Close request
      </Button>
    </ConfirmAction>
  );
}
