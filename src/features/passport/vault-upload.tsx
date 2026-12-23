"use client";

import { useEffect, useId, useRef, useState, useTransition, type DragEvent } from "react";
import { useRouter } from "next/navigation";
import { CloudUpload, FileImage, FileText, LoaderCircle, Lock, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useFeature } from "@/components/providers/feature-flags-provider";
import { uploadPrivateDocumentFile } from "@/lib/media/client-upload";
import { checkDocumentUpload, DOCUMENT_TYPES } from "@/lib/media/upload-rules";
import { formatBytes, labelFromFilename, vaultFileKind } from "@/lib/domain/passport-ui-helpers";
import { cn } from "@/lib/utils";

/** Feature key: passport-vault-dropzone */
export const PASSPORT_VAULT_DROPZONE_KEY = "passport-vault-dropzone";

const TYPE_LABEL: Record<string, string> = {
  "application/pdf": "PDF",
  "image/jpeg": "JPG",
  "image/png": "PNG",
  "image/webp": "WebP",
};

function FileKindIcon({ type, className }: { type: string; className?: string }) {
  return vaultFileKind(type) === "image" ? (
    <FileImage className={className} aria-hidden />
  ) : (
    <FileText className={className} aria-hidden />
  );
}

/**
 * Private document upload with a drag-and-drop zone, instant type and size
 * checks (same rules as the server), a preview of the chosen file, and a
 * label suggested from the file name.
 */
export function VaultUpload() {
  const router = useRouter();
  const [file, setFile] = useState<File | null>(null);
  const [label, setLabel] = useState("");
  const [labelEdited, setLabelEdited] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const inputRef = useRef<HTMLInputElement>(null);
  const dragDepth = useRef(0);
  const labelId = useId();
  const fileId = useId();
  const hintId = useId();
  const errorId = useId();
  const dropzone = useFeature(PASSPORT_VAULT_DROPZONE_KEY);

  const previewRef = useRef<string | null>(null);

  function setPreviewFor(next: File | null) {
    if (previewRef.current) URL.revokeObjectURL(previewRef.current);
    const url = next && vaultFileKind(next.type) === "image" ? URL.createObjectURL(next) : null;
    previewRef.current = url;
    setPreview(url);
  }

  useEffect(
    () => () => {
      if (previewRef.current) URL.revokeObjectURL(previewRef.current);
    },
    [],
  );

  function choose(next: File | null | undefined) {
    if (!next) return;
    const check = checkDocumentUpload(next.type, next.size);
    if (!check.ok) {
      // Drop any earlier pick too, so what is shown always matches what would upload.
      setFile(null);
      setPreviewFor(null);
      if (inputRef.current) inputRef.current.value = "";
      setError(check.error);
      return;
    }
    setError(null);
    setFile(next);
    setPreviewFor(next);
    if (!labelEdited || !label.trim()) {
      setLabel(labelFromFilename(next.name));
      setLabelEdited(false);
    }
  }

  function clear() {
    setFile(null);
    setPreviewFor(null);
    setError(null);
    if (inputRef.current) inputRef.current.value = "";
  }

  function onDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    dragDepth.current = 0;
    setDragging(false);
    if (pending) return;
    const dropped = event.dataTransfer.files;
    if (dropped.length > 1) toast.message("One file at a time", { description: "The first file was picked." });
    choose(dropped[0]);
  }

  return (
    <div className="rounded-lg border border-border bg-white p-3.5 sm:p-4">
      <div className="flex items-start gap-2.5 sm:gap-3">
        <span className="grid size-9 shrink-0 place-items-center rounded-md bg-surface-muted text-muted-foreground" aria-hidden>
          <Lock className="size-4" />
        </span>
        <div className="min-w-0">
          <h2 className="type-section">Upload a private document</h2>
          {/* The page intro already says these files are for verification and never on the public passport. */}
          <p className="mt-1 text-sm leading-6 text-text-secondary">Only you can open these files.</p>
        </div>
      </div>
      <form
        className="mt-3.5 space-y-3 sm:mt-4 sm:space-y-3.5"
        onSubmit={(event) => {
          event.preventDefault();
          if (!file) {
            setError("Choose a file first.");
            inputRef.current?.focus();
            return;
          }
          const data = new FormData();
          data.set("file", file);
          data.set("label", label.trim());
          start(async () => {
            const result = await uploadPrivateDocumentFile(data);
            if (!result.ok) {
              setError(result.error);
              return;
            }
            if (dropzone) toast.success("Document uploaded", { description: `${label.trim()} is in your private vault.` });
            setError(null);
            setFile(null);
            setPreviewFor(null);
            setLabel("");
            setLabelEdited(false);
            if (inputRef.current) inputRef.current.value = "";
            router.refresh();
          });
        }}
      >
        {dropzone ? null : (
          <div>
            <label htmlFor={fileId} className="block text-sm font-medium text-foreground">
              File
            </label>
            <input
              ref={inputRef}
              id={fileId}
              name="file"
              type="file"
              accept={DOCUMENT_TYPES.join(",")}
              aria-describedby={`${hintId}${error ? ` ${errorId}` : ""}`}
              disabled={pending}
              onChange={(event) => choose(event.currentTarget.files?.[0])}
              className="mt-1.5 block w-full min-w-0 text-sm text-text-secondary file:mr-3 file:h-11 file:cursor-pointer file:rounded-md file:border file:border-border file:bg-white file:px-3 file:text-sm file:font-medium file:text-foreground hover:file:bg-surface-muted sm:file:h-9"
            />
          </div>
        )}
        {dropzone ? (
        <div
          onDragEnter={(event) => {
            event.preventDefault();
            dragDepth.current += 1;
            setDragging(true);
          }}
          onDragOver={(event) => {
            event.preventDefault();
            event.dataTransfer.dropEffect = pending ? "none" : "copy";
          }}
          onDragLeave={() => {
            dragDepth.current = Math.max(0, dragDepth.current - 1);
            if (dragDepth.current === 0) setDragging(false);
          }}
          onDrop={onDrop}
          className={cn(
            "relative rounded-lg border-2 border-dashed transition-colors duration-200 focus-within:border-brand focus-within:ring-2 focus-within:ring-ring/30 motion-reduce:transition-none",
            dragging ? "border-brand bg-brand/5" : file ? "border-border bg-white" : "border-border-strong/60 bg-surface-muted/50 hover:border-brand/50",
          )}
        >
          <input
            ref={inputRef}
            id={fileId}
            name="file"
            type="file"
            accept={DOCUMENT_TYPES.join(",")}
            className="sr-only"
            aria-describedby={`${hintId}${error ? ` ${errorId}` : ""}`}
            disabled={pending}
            onChange={(event) => choose(event.currentTarget.files?.[0])}
          />
          {file ? (
            <div className="flex items-center gap-3 p-3 sm:p-3.5">
              {preview ? (
                // eslint-disable-next-line @next/next/no-img-element -- local object URL preview
                <img src={preview} alt="" className="size-14 shrink-0 rounded-md border border-border object-cover" />
              ) : (
                <span className="grid size-14 shrink-0 place-items-center rounded-md bg-surface-muted text-muted-foreground">
                  <FileKindIcon type={file.type} className="size-6" />
                </span>
              )}
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium text-foreground" title={file.name}>
                  {file.name}
                </p>
                <p className="text-xs text-muted-foreground">
                  {TYPE_LABEL[file.type] ?? "File"} · {formatBytes(file.size)}
                </p>
                <label htmlFor={fileId} className="mt-1 inline-flex min-h-11 cursor-pointer items-center text-sm font-medium text-brand underline-offset-4 hover:underline sm:min-h-0">
                  Choose a different file
                </label>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="size-11 shrink-0 sm:size-9"
                onClick={clear}
                disabled={pending}
                aria-label={`Remove ${file.name}`}
              >
                <X aria-hidden />
              </Button>
            </div>
          ) : (
            <label
              htmlFor={fileId}
              className="flex min-h-36 cursor-pointer flex-col items-center justify-center gap-1.5 px-4 py-6 text-center"
            >
              <span
                className={cn(
                  "grid size-11 place-items-center rounded-full bg-white text-brand shadow-[var(--shadow-xs)] transition-transform duration-200 motion-reduce:transition-none",
                  dragging && "motion-safe:scale-110",
                )}
                aria-hidden
              >
                <CloudUpload className="size-5" />
              </span>
              <span className="text-sm font-medium text-foreground">
                {dragging ? "Drop to add this file" : (
                  <>
                    <span className="hidden sm:inline">Drag a file here or </span>
                    <span className="text-brand underline-offset-4 sm:underline">
                      <span className="sm:hidden">Choose a file</span>
                      <span className="hidden sm:inline">browse</span>
                    </span>
                  </>
                )}
              </span>
            </label>
          )}
        </div>
        ) : null}
        <p id={hintId} className={cn("text-xs text-muted-foreground", dropzone && "-mt-1.5")}>
          PDF, JPG, PNG or WebP, up to 10 MB.
        </p>
        <div>
          <label htmlFor={labelId} className="block text-sm font-medium text-foreground">
            Label
          </label>
          <Input
            id={labelId}
            name="label"
            value={label}
            onChange={(event) => {
              setLabel(event.target.value);
              setLabelEdited(true);
            }}
            placeholder="Trade certificate, drawing set…"
            required
            maxLength={120}
            disabled={pending}
            className="mt-1.5 h-11 sm:h-10"
          />
        </div>
        {error ? (
          <p id={errorId} className="text-sm text-destructive" role="alert">
            {error}
          </p>
        ) : null}
        <Button type="submit" disabled={pending || !file} aria-busy={pending} className="h-11 w-full gap-1.5 sm:h-9 sm:w-auto sm:px-5">
          {pending ? <LoaderCircle className="animate-spin motion-reduce:animate-none" aria-hidden /> : null}
          {pending ? "Uploading…" : "Upload to vault"}
        </Button>
      </form>
    </div>
  );
}
