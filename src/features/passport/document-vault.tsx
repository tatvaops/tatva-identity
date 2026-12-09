"use client";

import { useId, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { format } from "date-fns";
import { FileText, Lock } from "lucide-react";
import { DirectoryList, DirectoryListItem } from "@/components/cards/directory-list";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { EmptyState } from "@/components/states/empty-state";
import { createPrivateDocumentUrl, deletePrivateDocument } from "@/lib/actions/media";
import { uploadPrivateDocumentFile } from "@/lib/media/client-upload";

type BusyAction = { kind: "upload" } | { kind: "open" | "delete"; id: string } | null;

function safeDate(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : format(date, "d MMM yyyy");
}

export function DocumentVault({
  documents,
}: Readonly<{
  documents: { id: string; label: string; createdAt: string }[];
}>) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const [busy, setBusy] = useState<BusyAction>(null);
  const labelId = useId();
  const fileId = useId();
  const isBusy = (kind: "upload" | "open" | "delete", id?: string) =>
    pending && busy !== null && busy.kind === kind && (kind === "upload" || ("id" in busy && busy.id === id));

  return (
    <div className="space-y-4 sm:space-y-5">
      <div className="rounded-lg border border-border bg-white p-3.5 sm:p-4">
        <div className="flex items-start gap-2.5 sm:gap-3">
          <span className="grid size-9 shrink-0 place-items-center rounded-md bg-surface-muted text-muted-foreground" aria-hidden>
            <Lock className="size-4" />
          </span>
          <div className="min-w-0">
            <h2 className="type-section">Upload a private document</h2>
            <p className="mt-1 text-sm leading-6 text-text-secondary">
              Only you can open these files. They support verification and never appear on your public passport.
            </p>
          </div>
        </div>
        <form
          className="mt-3.5 space-y-3 sm:mt-4 sm:space-y-3.5"
          onSubmit={(event) => {
            event.preventDefault();
            const form = event.currentTarget;
            const data = new FormData(form);
            setBusy({ kind: "upload" });
            start(async () => {
              const result = await uploadPrivateDocumentFile(data);
              if (!result.ok) setError(result.error);
              else {
                setError(null);
                form.reset();
                router.refresh();
              }
            });
          }}
        >
          <div>
            <label htmlFor={labelId} className="block text-sm font-medium text-foreground">
              Label
            </label>
            <Input
              id={labelId}
              name="label"
              placeholder="Trade certificate, drawing set…"
              required
              className="mt-1.5 h-11 sm:h-10"
            />
          </div>
          <div>
            <label htmlFor={fileId} className="block text-sm font-medium text-foreground">
              File
            </label>
            <input
              id={fileId}
              name="file"
              type="file"
              accept="image/jpeg,image/png,image/webp,application/pdf"
              required
              aria-describedby={`${fileId}-hint`}
              className="mt-1.5 block w-full min-w-0 text-sm text-text-secondary file:mr-3 file:h-11 file:cursor-pointer file:rounded-md file:border file:border-border file:bg-white file:px-3 file:text-sm file:font-medium file:text-foreground hover:file:bg-surface-muted sm:file:h-9"
            />
            <p id={`${fileId}-hint`} className="mt-1.5 text-xs text-muted-foreground">
              PDF, JPG, PNG or WebP.
            </p>
          </div>
          {error && busy?.kind === "upload" ? (
            <p className="text-sm text-destructive" role="alert">
              {error}
            </p>
          ) : null}
          <Button type="submit" disabled={pending} aria-busy={isBusy("upload")} className="h-11 w-full sm:h-9 sm:w-auto sm:px-5">
            {isBusy("upload") ? "Uploading…" : "Upload"}
          </Button>
        </form>
      </div>

      <section aria-labelledby="vault-list-title" className="space-y-3">
        <div className="flex items-baseline justify-between gap-2">
          <h2 id="vault-list-title" className="type-section">
            Your documents
          </h2>
          {documents.length > 0 ? (
            <p className="type-meta">
              {documents.length} {documents.length === 1 ? "file" : "files"}
            </p>
          ) : null}
        </div>
        {error && busy?.kind !== "upload" ? (
          <p className="text-sm text-destructive" role="alert">
            {error}
          </p>
        ) : null}
        {documents.length === 0 ? (
          <EmptyState
            title="No documents yet"
            body="Uploads stay private. Add certificates, KYC files, or drawings you may need for verification."
          />
        ) : (
          <DirectoryList>
            {documents.map((document) => {
              const added = safeDate(document.createdAt);
              return (
                <DirectoryListItem
                  key={document.id}
                  className="flex flex-col gap-3 px-3.5 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:px-4"
                >
                  <div className="flex min-w-0 items-start gap-3">
                    <FileText className="mt-0.5 size-5 shrink-0 text-muted-foreground" aria-hidden />
                    <div className="min-w-0">
                      <p className="break-words text-sm font-medium text-foreground">{document.label}</p>
                      {added ? <p className="text-xs text-muted-foreground">Added {added}</p> : null}
                    </div>
                  </div>
                  <div className="grid shrink-0 grid-cols-2 gap-2 sm:flex">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="h-11 sm:h-8"
                      disabled={pending}
                      aria-busy={isBusy("open", document.id)}
                      aria-label={`Open ${document.label}`}
                      onClick={() => {
                        setBusy({ kind: "open", id: document.id });
                        start(async () => {
                          const result = await createPrivateDocumentUrl(document.id);
                          if (!result.ok || !result.id) {
                            setError(result.ok ? "Could not open that document." : result.error);
                            return;
                          }
                          window.open(result.id, "_blank", "noopener,noreferrer");
                        });
                      }}
                    >
                      {isBusy("open", document.id) ? "Opening…" : "Open"}
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      className="h-11 text-destructive hover:text-destructive sm:h-8"
                      disabled={pending}
                      aria-busy={isBusy("delete", document.id)}
                      aria-label={`Delete ${document.label}`}
                      onClick={() => {
                        setBusy({ kind: "delete", id: document.id });
                        start(async () => {
                          const result = await deletePrivateDocument(document.id);
                          if (!result.ok) setError(result.error);
                          else {
                            setError(null);
                            router.refresh();
                          }
                        });
                      }}
                    >
                      {isBusy("delete", document.id) ? "Deleting…" : "Delete"}
                    </Button>
                  </div>
                </DirectoryListItem>
              );
            })}
          </DirectoryList>
        )}
      </section>
    </div>
  );
}
