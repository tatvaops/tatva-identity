"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Film, ImagePlus, X } from "lucide-react";
import { PhotoFrame } from "@/components/identity/media-photo";
import { FilePicker } from "@/components/ui/file-picker";
import { Input } from "@/components/ui/input";
import { uploadPublicMedia } from "@/lib/media/client-upload";
import { mediaTypeForPath, type JournalMedia } from "@/lib/domain/site-journal";
import { cn } from "@/lib/utils";

export const MAX_ENTRY_MEDIA = 12;

const MEDIA_ACCEPT = "image/jpeg,image/png,image/webp,image/gif,video/mp4,video/webm";
const COVER_ACCEPT = "image/jpeg,image/png,image/webp,image/gif";

const TEXT_BUTTON =
  "inline-flex min-h-11 items-center rounded px-1 text-sm font-medium underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50 sm:min-h-10";

/**
 * A journal's cover photo: upload first, an image link behind "Paste a link instead", and
 * "Remove cover" once one is set. The form keeps the value and runs the upload.
 */
export function JournalCoverPicker({
  id,
  describedBy,
  value,
  onChange,
  onFile,
  uploading,
  status,
}: Readonly<{
  /** The field label's target: the link box while it is open, else the file chooser. */
  id: string;
  describedBy?: string;
  /** An https link or an uploaded photo's storage id; empty for no cover. */
  value: string;
  onChange: (next: string) => void;
  onFile: (file: File) => void;
  uploading: boolean;
  /** The polite status line: upload progress or result. */
  status: string;
}>) {
  // A saved link opens with its box showing, so it can be read and changed.
  const [linkOpen, setLinkOpen] = useState(() => /^https?:\/\//i.test(value));
  const fileRef = useRef<HTMLInputElement>(null);
  const linkRef = useRef<HTMLInputElement>(null);
  // "Paste a link instead" and "Remove cover" disappear when pressed, so focus moves to the
  // control that takes their place once it renders. Set only by a press: a saved link that
  // opens the box on load never takes focus.
  const focusNext = useRef<"link" | "file" | null>(null);
  useEffect(() => {
    const target = focusNext.current;
    if (!target) return;
    focusNext.current = null;
    (target === "link" ? linkRef : fileRef).current?.focus();
  }, [linkOpen, value]);
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <FilePicker
          // While the link box is closed, the field label points at the file chooser.
          id={linkOpen ? undefined : id}
          inputRef={fileRef}
          icon={<ImagePlus aria-hidden />}
          label={value ? "Replace cover photo" : "Upload cover photo"}
          accept={COVER_ACCEPT}
          pending={uploading}
          describedBy={describedBy}
          onFiles={([file]) => {
            if (!file) return;
            setLinkOpen(false);
            onFile(file);
          }}
        />
        {linkOpen ? null : (
          <button
            type="button"
            className={cn(TEXT_BUTTON, "text-brand")}
            disabled={uploading}
            onClick={() => {
              focusNext.current = "link";
              setLinkOpen(true);
            }}
          >
            Paste a link instead
          </button>
        )}
        {value ? (
          <button
            type="button"
            className={cn(TEXT_BUTTON, "text-destructive")}
            disabled={uploading}
            onClick={() => {
              focusNext.current = "file";
              onChange("");
            }}
          >
            Remove cover
          </button>
        ) : null}
      </div>
      {linkOpen ? (
        <Input
          ref={linkRef}
          id={id}
          name="cover_media"
          inputMode="url"
          value={value}
          onChange={(event) => onChange(event.target.value)}
          placeholder="https://…"
          aria-describedby={describedBy}
          className="h-11 sm:h-10"
        />
      ) : null}
      <p className="text-xs text-muted-foreground" aria-live="polite">
        {status}
      </p>
    </div>
  );
}

/**
 * Site photos and short videos for a weekly entry. Files go straight to
 * storage through the existing direct-upload helper (kind "journal"); the
 * server action re-checks that every item is the author's own upload.
 */
export function JournalMediaPicker({
  value,
  onChange,
  onBusyChange,
}: Readonly<{
  value: JournalMedia[];
  onChange: (next: JournalMedia[]) => void;
  onBusyChange?: (busy: boolean) => void;
}>) {
  const inputId = useId();
  const hintId = `${inputId}-hint`;
  const [status, setStatus] = useState<string>("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const room = MAX_ENTRY_MEDIA - value.length;

  async function upload(files: File[]) {
    setError(null);
    if (files.length === 0) return;
    if (files.length > room) {
      setError(`You can attach ${room} more ${room === 1 ? "file" : "files"} to this entry.`);
      return;
    }
    setBusy(true);
    onBusyChange?.(true);
    let next = [...value];
    for (const [index, file] of files.entries()) {
      setStatus(`Uploading ${index + 1} of ${files.length}…`);
      const data = new FormData();
      data.set("file", file);
      data.set("kind", "journal");
      const uploaded = await uploadPublicMedia(data);
      if (!uploaded.ok || !uploaded.id) {
        setError(uploaded.ok ? "The upload did not finish. Try again." : uploaded.error);
        break;
      }
      next = [...next, { type: mediaTypeForPath(uploaded.id), url: uploaded.id }];
      onChange(next);
    }
    setStatus("");
    setBusy(false);
    onBusyChange?.(false);
  }

  return (
    <div className="space-y-3">
      <div>
        <p className="flex items-baseline gap-1.5 text-sm font-medium text-foreground">
          <span>Site photos and videos</span>
          <span className="text-xs font-normal text-muted-foreground">Optional</span>
        </p>
        <div className="mt-1.5">
          {/* The list below says what is attached, so the button never says "No file chosen". */}
          <FilePicker
            icon={<ImagePlus aria-hidden />}
            label={value.length > 0 ? "Add more photos or videos" : "Add photos or videos"}
            accept={MEDIA_ACCEPT}
            multiple
            pending={busy}
            disabled={room <= 0}
            describedBy={hintId}
            onFiles={(files) => void upload(files)}
          />
        </div>
        <p id={hintId} className="mt-1.5 text-xs leading-5 text-muted-foreground">
          Up to {MAX_ENTRY_MEDIA} files. Photos up to 5 MB, MP4 or WebM videos up to 50 MB. They are public once the journal
          is published, so leave out faces, phone numbers and documents.
        </p>
        <p className="mt-1 text-xs text-muted-foreground" aria-live="polite">
          {status}
        </p>
        {error ? (
          <p className="mt-1 text-sm text-destructive" role="alert">
            {error}
          </p>
        ) : null}
      </div>
      {value.length > 0 ? (
        <ul className="grid gap-3 sm:grid-cols-2" aria-label="Attached files">
          {value.map((item, index) => (
            <li key={item.url} className="flex gap-3 rounded-md border border-border bg-white p-2">
              {item.type === "image" ? (
                <PhotoFrame src={item.url} alt="" className="size-16 shrink-0 rounded" />
              ) : (
                <span className="grid size-16 shrink-0 place-items-center rounded bg-surface-muted text-muted-foreground">
                  <Film className="size-5" aria-hidden />
                  <span className="sr-only">Video</span>
                </span>
              )}
              <div className="min-w-0 flex-1 space-y-1.5">
                <label className="sr-only" htmlFor={`${inputId}-caption-${index}`}>
                  Caption for file {index + 1}
                </label>
                <Input
                  id={`${inputId}-caption-${index}`}
                  value={item.caption ?? ""}
                  maxLength={300}
                  placeholder={item.type === "image" ? "Caption (optional)" : "Video caption (optional)"}
                  className="h-11 sm:h-9"
                  onChange={(event) =>
                    onChange(value.map((media, i) => (i === index ? { ...media, caption: event.target.value } : media)))
                  }
                />
                <button
                  type="button"
                  className="inline-flex min-h-11 items-center gap-1 rounded px-1 text-xs font-medium text-destructive underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:min-h-7"
                  onClick={() => onChange(value.filter((_, i) => i !== index))}
                  disabled={busy}
                >
                  <X className="size-3.5" aria-hidden />
                  Remove file {index + 1}
                </button>
              </div>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
