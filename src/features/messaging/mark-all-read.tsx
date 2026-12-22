"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { CheckCheck } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { markAllNotificationsRead } from "@/lib/actions/growth";

export function MarkAllReadButton() {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <Button
      variant="outline"
      size="sm"
      className="h-11 sm:h-8"
      disabled={pending}
      aria-busy={pending}
      onClick={() =>
        start(async () => {
          try {
            const result = await markAllNotificationsRead();
            // Said when it did not happen, instead of leaving the dots in place without a word.
            if (!result.ok) {
              toast.error(result.error);
              return;
            }
            router.refresh();
          } catch {
            toast.error("Could not reach IDENTITI. Check your connection and try again.");
          }
        })
      }
    >
      <CheckCheck aria-hidden />
      {pending ? "Marking…" : "Mark all read"}
    </Button>
  );
}
