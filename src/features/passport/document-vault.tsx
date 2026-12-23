import { EyeOff, Files, History } from "lucide-react";
import { VaultBrowser, VaultDate, type VaultDocument } from "@/features/passport/vault-browser";
import { VaultUpload } from "@/features/passport/vault-upload";
import { isFeatureEnabled } from "@/lib/features/flags";

// Same key as PASSPORT_VAULT_BROWSER_KEY in vault-browser.tsx. It is repeated
// here because a value exported from a "use client" module reaches a server
// component as a client reference, not as the string.
const VAULT_BROWSER_KEY = "passport-vault-browser";

/** ISO timestamp of the most recent upload, or null when there is none. */
function lastAdded(documents: VaultDocument[]) {
  let latest: number | null = null;
  for (const doc of documents) {
    const t = new Date(doc.createdAt).getTime();
    if (!Number.isNaN(t) && (latest === null || t > latest)) latest = t;
  }
  return latest === null ? null : new Date(latest).toISOString();
}

function VaultSummary({ documents }: Readonly<{ documents: VaultDocument[] }>) {
  const latest = lastAdded(documents);
  const cells = [
    {
      key: "files",
      icon: <Files className="size-4" aria-hidden />,
      label: "Files",
      value: <span className="tabular-nums">{documents.length}</span>,
    },
    {
      key: "latest",
      icon: <History className="size-4" aria-hidden />,
      label: "Last added",
      // Formatted by the same client helper as the rows, so both show one date.
      value: latest ? <VaultDate value={latest} /> : "Nothing yet",
    },
    {
      key: "visibility",
      icon: <EyeOff className="size-4" aria-hidden />,
      label: "Visible to",
      value: "Only you",
    },
  ];
  return (
    <dl className="grid grid-cols-3 divide-x divide-border overflow-hidden rounded-lg border border-border bg-white">
      {cells.map((cell) => (
        <div key={cell.key} className="min-w-0 px-3 py-2.5 sm:px-4 sm:py-3">
          <dt className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <span className="hidden sm:inline-flex">{cell.icon}</span>
            {cell.label}
          </dt>
          <dd className="mt-0.5 truncate text-sm font-semibold text-foreground sm:text-[15px]">{cell.value}</dd>
        </div>
      ))}
    </dl>
  );
}

/**
 * The owner's private document vault: summary, upload (drag-and-drop when
 * passport-vault-dropzone is on) and the searchable list (passport-vault-browser).
 *
 * The summary strip and the two-column layout belong to passport-vault-browser:
 * with the flag off the vault is the earlier stacked upload + list.
 *
 * Pass `loadFailed` when the documents could not be loaded. The summary and
 * the list are then left out, so the page never states "0 files" or
 * "No documents yet" about a vault it could not read.
 */
export async function DocumentVault({
  documents,
  loadFailed = false,
}: Readonly<{
  documents: VaultDocument[];
  loadFailed?: boolean;
}>) {
  const browserOn = await isFeatureEnabled(VAULT_BROWSER_KEY);
  if (loadFailed) return <VaultUpload />;
  if (!browserOn) {
    return (
      <div className="space-y-4 sm:space-y-5">
        <VaultUpload />
        <VaultBrowser documents={documents} />
      </div>
    );
  }
  return (
    <div className="space-y-4 sm:space-y-5">
      {/* An empty vault opens on the upload card, not on a strip of zeros. */}
      {documents.length > 0 ? <VaultSummary documents={documents} /> : null}
      <div className="grid gap-4 sm:gap-5 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:items-start">
        <div className="lg:sticky lg:top-[calc(4.5rem+env(safe-area-inset-top))]">
          <VaultUpload />
        </div>
        <VaultBrowser documents={documents} />
      </div>
    </div>
  );
}
