"use client";

import type { Ref } from "react";
import { MoreHorizontal, type LucideIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";

/*
 * OverflowMenu: the one ⋯ menu for secondary actions on a card (Mute, Report…, Delete…),
 * built on the shared DropdownMenu. Written to be shared: it knows nothing about posts, so it
 * can move to src/components/ui once other cards (jobs, gigs, people) use it.
 *
 * - The trigger is a 44px circle on phones and 36px from sm up, named by `label`.
 * - Destructive actions sit last, under a separator, in red.
 * - An action that opens a dialog sets the dialog's open state in `onSelect`. Render that
 *   dialog OUTSIDE the menu (a dialog inside the menu unmounts when the menu closes), and give
 *   focus back to the trigger when it closes: pass `triggerRef` for that.
 * - Labels of actions that ask for more (a dialog) end with "…".
 */

export type OverflowMenuAction = Readonly<{
  key: string;
  label: string;
  icon?: LucideIcon;
  /** Deletes or removes something. Rendered last, in red. */
  destructive?: boolean;
  disabled?: boolean;
  onSelect: () => void;
}>;

export function OverflowMenu({
  label,
  actions,
  triggerRef,
  align = "end",
  className,
}: Readonly<{
  /** Accessible name of the ⋯ button, e.g. "More actions for this post". */
  label: string;
  actions: readonly OverflowMenuAction[];
  triggerRef?: Ref<HTMLButtonElement>;
  align?: "start" | "center" | "end";
  className?: string;
}>) {
  if (actions.length === 0) return null;
  const safe = actions.filter((action) => !action.destructive);
  const destructive = actions.filter((action) => action.destructive);
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          ref={triggerRef}
          type="button"
          variant="ghost"
          size="icon"
          aria-label={label}
          className={cn(
            "size-11 shrink-0 rounded-full text-muted-foreground hover:text-foreground data-[state=open]:bg-[color-mix(in_srgb,var(--foreground)_6%,transparent)] data-[state=open]:text-foreground sm:size-9 [&_svg]:size-5",
            className,
          )}
        >
          <MoreHorizontal aria-hidden />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align={align} className="w-60 max-w-[calc(100vw-1.5rem)]">
        {safe.map((action) => (
          <OverflowItem key={action.key} action={action} />
        ))}
        {safe.length > 0 && destructive.length > 0 ? <DropdownMenuSeparator /> : null}
        {destructive.map((action) => (
          <OverflowItem key={action.key} action={action} />
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function OverflowItem({ action }: Readonly<{ action: OverflowMenuAction }>) {
  const Icon = action.icon;
  return (
    <DropdownMenuItem
      disabled={action.disabled}
      onSelect={() => action.onSelect()}
      className={cn(
        "text-[14px]",
        action.destructive
          ? "text-destructive data-[highlighted]:text-destructive [&_svg]:text-destructive"
          : "[&_svg]:text-muted-foreground",
      )}
    >
      {Icon ? <Icon aria-hidden /> : null}
      <span className="min-w-0 truncate">{action.label}</span>
    </DropdownMenuItem>
  );
}
