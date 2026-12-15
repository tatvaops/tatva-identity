"use client";

import { useState, useTransition } from "react";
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
  const [value, setValue] = useState(defaultValue ?? "");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const video = kind === "video";
  const fileAccept = video ? "video/mp4,video/webm" : "image/jpeg,image/png,image/webp,image/gif";
  const previewUrl = !video ? publicMediaUrl(value) ?? (value.startsWith("http") ? value : null) : null;

  return (
    <div className="grid gap-2 rounded-lg border border-border bg-surface-muted/30 p-3">
      <p className="text-xs font-medium text-foreground">{label}</p>
      <Input
        name={name}
        value={value}
        onChange={(event) => {
          setValue(event.target.value);
          setError(null);
        }}
        placeholder={
          placeholder ??
          (video ? "YouTube link, media URL or upload below" : "Paste a URL or upload from this device")
        }
        aria-label={`${label} URL`}
        disabled={pending}
      />
      <div className="flex flex-wrap items-center gap-2">
        <Button type="button" size="sm" variant="outline" disabled={pending} asChild>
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
        <p className="text-xs text-muted-foreground">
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