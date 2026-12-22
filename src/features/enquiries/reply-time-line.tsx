import { MessageSquareReply } from "lucide-react";
import { REPLY_TIME_HINT } from "@/lib/domain/enquiry";
import { cn } from "@/lib/utils";

/**
 * "Usually replies within a day", from real first replies to requests sent on
 * IDENTITI (enquiry_reply_median). Renders nothing without a figure: no
 * placeholder, no zero. Usable from server and client components.
 */
export function ReplyTimeLine({ line, className }: Readonly<{ line: string | null | undefined; className?: string }>) {
  if (!line) return null;
  return (
    <p className={cn("inline-flex min-w-0 items-center gap-1.5 text-xs leading-5 text-muted-foreground", className)} title={REPLY_TIME_HINT}>
      <MessageSquareReply className="size-3.5 shrink-0" aria-hidden />
      <span className="min-w-0">{line}</span>
      <span className="sr-only"> ({REPLY_TIME_HINT})</span>
    </p>
  );
}
