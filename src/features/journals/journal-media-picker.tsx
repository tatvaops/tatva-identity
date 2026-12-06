"use client";

import { useId, useState } from "react";
import { Film, X } from "lucide-react";
import { PhotoFrame } from "@/components/identity/media-photo";
import { Input } from "@/components/ui/input";
import { uploadPublicMedia } from "@/lib/media/client-upload";
import { mediaTypeForPath, type JournalMedia } from "@/lib/domain/site-journal";

export const MAX_ENTRY_MEDIA = 12;

const FILE_INPUT =
  "block w-full min-w-0 text-sm text-text-secondary file:mr-3 file:h-11 file:cursor-pointer file:rounded-md file:border file:border-border file:bg-white file:px-3 file:text-sm file:font-medium file:text-foreground hover:file:bg-surface-muted sm:file:h-9";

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
        <label htmlFor={inputId} className="flex items-baseline justify-between gap-2 text-sm font-medium text-foreground">
          <span>Site photos and videos</span>
          <span className="text-xs font-normal text-muted-foreground">Optional</span>
        </label>
        <input
          id={inputId}
          type="file"
          multiple
          accept="image/jpeg,image/png,image/webp,image/gif,video/mp4,video/webm"
          aria-describedby={hintId}
          disabled={busy || room <= 0}
          className={`mt-1.5 ${FILE_INPUT}`}
          onChange={(event) => {
            const files = Array.from(event.target.files ?? []);
            event.target.value = "";
            void upload(files);
          }}
        />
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
