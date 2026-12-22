"use client";

import { useEffect, useId, useRef, useState, useTransition } from "react";
import Image from "next/image";
import { toast } from "sonner";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { uploadPublicMedia } from "@/lib/media/client-upload";
import { publicMediaUrl } from "@/lib/media/public-url";

export function AdminMediaField({
  name,
  label,
  defaultValue,
  placeholder,
  kind = "image",
}: {
  name: string;
  label: string;
  defaultValue?: string | null;
  placeholder?: string;
  kind?: "image" | "video";
}) {
  const id = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const initial = defaultValue ?? "";
  const [value, setValue] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const video = kind === "video";
  const fileAccept = video ? "video/mp4,video/webm" : "image/jpeg,image/png,image/webp,image/gif";
  const previewUrl = !video ? publicMediaUrl(value) ?? (value.startsWith("http") ? value : null) : null;

  // A create form that stays on the page resets after it publishes. This field is controlled, so
  // form.reset() alone would keep the previous record's image or video for the next one: clear it too.
  useEffect(() => {
    const form = inputRef.current?.form;
    if (!form) return;
    const onReset = () => {
      setValue(initial);
      setError(null);
    };
    form.addEventListener("reset", onReset);
    return () => form.removeEventListener("reset", onReset);
  }, [initial]);

  // While a file uploads, the value this field will save is about to change. Saving now would write
  // the old value, so the form is not submitted until the upload is done. The listener sits on the
  // form itself, so the event never reaches the form's own submit handler.
  useEffect(() => {
    if (!pending) return;
    const form = inputRef.current?.form;
    if (!form) return;
    const holdSubmit = (event: SubmitEvent) => {
      event.preventDefault();
      // Also keeps a second uploading field in the same form from repeating the message.
      event.stopImmediatePropagation();
      toast.error("Still uploading", { description: `${label} is still uploading. Save again once it finishes.` });
    };
    form.addEventListener("submit", holdSubmit);
    return () => form.removeEventListener("submit", holdSubmit);
  }, [pending, label]);

  return (
    <div className="grid min-w-0 content-start gap-2 rounded-lg border border-border bg-surface-muted/30 p-3">
      <label htmlFor={id} className="text-xs font-medium text-foreground">
        {label}
      </label>
      <Input
        ref={inputRef}
        id={id}
        name={name}
        className="h-11 text-base sm:h-9 sm:text-sm"
        aria-describedby={`${id}-hint`}
        aria-busy={pending}
        value={value}
        onChange={(event) => {
          setValue(event.target.value);
          setError(null);
        }}
        placeholder={
          placeholder ??
          (video ? "YouTube link, media URL or upload below" : "Paste a URL or upload from this device")
        }
        // Read-only, not disabled: a disabled field is left out of the form, and a save would then
        // clear the stored image.
        readOnly={pending}
      />
      <div className="flex flex-wrap items-center gap-2">
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={pending}
          className="h-11 focus-within:ring-2 focus-within:ring-ring focus-within:ring-offset-2 sm:h-8"
          asChild
        >
          <label className="cursor-pointer">
            <span className="sr-only">Upload {label}</span>
            {pending ? "Uploading…" : "Upload file"}
            <input
              type="file"
              accept={fileAccept}
              disabled={pending}
              className="sr-only"
              onChange={(event) => {
                const file = event.target.files?.[0];
                if (!file) return;
                const form = new FormData();
                form.set("file", file);
                form.set("kind", video ? "video" : "media");
                start(async () => {
                  const result = await uploadPublicMedia(form);
                  if (!result.ok) {
                    setError(result.error);
                    toast.error(result.error);
                    return;
                  }
                  setError(null);
                  setValue(result.id ?? "");
                  toast.success(`${label} uploaded`);
                  event.target.value = "";
                });
              }}
            />
          </label>
        </Button>
        <p id={`${id}-hint`} className="text-xs text-muted-foreground">
          {video ? "MP4 or WebM under 50 MB, or paste YouTube / URL" : "JPEG, PNG, WebP or GIF under 5 MB, or paste URL"}
        </p>
      </div>
      {previewUrl ? (
        <div className="relative h-36 w-full max-w-sm overflow-hidden rounded-xl border border-border bg-white shadow-[var(--shadow-xs)]">
          <Image src={previewUrl} alt="" fill className="object-cover" sizes="384px" unoptimized />
        </div>
      ) : null}
      {error ? (
        <p className="text-xs text-rose-700" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}