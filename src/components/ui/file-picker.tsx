"use client";

import type { ReactNode, Ref } from "react";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/**
 * A file input that looks like an outline button: the label makes the whole pill the target,
 * and the input stays in the tab order (focus shows on the pill). It never prints the
 * browser's "No file chosen": the form says what is attached. The input is cleared after
 * each choice, so the same file can be chosen again. 44px tall on phones.
 */
export function FilePicker({
  label,
  accept,
  onFiles,
  multiple = false,
  pending = false,
  disabled = false,
  describedBy,
  id,
  inputRef,
  icon,
}: Readonly<{
  /** The pill's text, which also names the input for screen readers. */
  label: string;
  accept: string;
  /** Called with the chosen files, never with none. */
  onFiles: (files: File[]) => void;
  multiple?: boolean;
  /** An upload is running: the pill reads "Uploading…" and takes no new files. */
  pending?: boolean;
  disabled?: boolean;
  describedBy?: string;
  /** Lets an outer field label open the file chooser too. */
  id?: string;
  /** Lets the form move focus to the file chooser. */
  inputRef?: Ref<HTMLInputElement>;
  /** A decorative icon before the text. */
  icon?: ReactNode;
}>) {
  const off = pending || disabled;
  return (
    <label
      className={cn(
        buttonVariants({ variant: "outline" }),
        "h-11 cursor-pointer has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring has-[:focus-visible]:ring-offset-2 sm:h-10",
        off && "pointer-events-none opacity-50",
      )}
    >
      {icon}
      {pending ? "Uploading…" : label}
      <input
        ref={inputRef}
        id={id}
        type="file"
        className="sr-only"
        accept={accept}
        multiple={multiple}
        disabled={off}
        aria-describedby={describedBy}
        onChange={(event) => {
          const files = Array.from(event.target.files ?? []);
          event.target.value = "";
          if (files.length > 0) onFiles(files);
        }}
      />
    </label>
  );
}
