"use client";

import { useState, type ComponentProps } from "react";
import { Button } from "@/components/ui/button";
import { OwnerDeleteButton } from "@/components/identity/owner-delete-button";
import { PassportEntryEditor } from "@/features/profile/profile-edit";
import type { PassportEntryEdit } from "@/lib/data/profile-write";

const TOUCH = "h-11 sm:h-8";

/**
 * Edit and Remove for one of the member's own passport entries.
 * - `edit` is the entry as plain data from `editable*` in lib/data/profile-write. It is null when
 *   the entry cannot be edited (a checked credential, say): then only Remove shows.
 * - Server components pass `onDelete` as a bound action (`remove.bind(null, { id })`), never an inline function.
 */
export function OwnerEntryActions({
  name,
  edit,
  onDelete,
}: {
  /** What the entry is called, read out with the buttons. */
  name: string;
  edit: PassportEntryEdit | null;
  onDelete: ComponentProps<typeof OwnerDeleteButton>["onDelete"];
}) {
  const [asking, setAsking] = useState(false);
  const [open, setOpen] = useState(false);
  // Each opening mounts a fresh window, so it starts from the entry as the page shows it now.
  const [opening, setOpening] = useState(0);
  return (
    <span className="inline-flex shrink-0 items-start gap-1">
      {/* Edit steps aside while Remove asks "Yes, remove", so the row never runs out of room on a phone. */}
      {edit && !asking ? (
        <Button
          type="button"
          size="sm"
          variant="ghost"
          className={TOUCH}
          aria-label={`Edit ${name}`}
          aria-haspopup="dialog"
          onClick={() => {
            setOpening((count) => count + 1);
            setOpen(true);
          }}
        >
          Edit
        </Button>
      ) : null}
      <OwnerDeleteButton name={name} onDelete={onDelete} onAskingChange={setAsking} />
      {edit && opening > 0 ? (
        <PassportEntryEditor key={opening} entry={edit} open={open} onClose={() => setOpen(false)} />
      ) : null}
    </span>
  );
}
