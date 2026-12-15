"use client";

import { useId, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  adminGrantOperator,
  adminLinkProductProject,
  adminMintCredential,
  adminReviewVerification,
  adminSaveOperatorNote,
  adminSaveBrandProduct,
  adminSetOrganisationCheck,
  adminSaveForumLink,
  adminSetAiReviewSource,
  adminSetCertificationState,
  adminSetOrgCredentialState,
  adminAddProjectContributor,
  adminSavePerformance,
  adminSavePortfolioItem,
  adminSaveSkillFact,
  adminSaveStrength,
  adminSaveSupervisorReview,
  adminSaveVideo,
  adminSetOrganisationMedia,
  adminSetPassportKind,
  adminSetProfileMedia,
  adminSetProjectMedia,
} from "@/lib/admin/actions";
import { AdminMediaField } from "@/features/admin/admin-media-field";
import { AdminConfirmDialog } from "@/features/admin/admin-confirm";
import { EVIDENCE_NOTE_MAX, EVIDENCE_NOTE_MIN, type OrganisationCheck } from "@/features/admin/admin-trust";

const EVIDENCE_HINT = `What you checked and against which record (at least ${EVIDENCE_NOTE_MIN} characters). Kept in the operator audit log, never shown publicly. No Aadhaar, bank or medical details.`;

/** Evidence note field for operator forms that create or change trust evidence. */
function EvidenceField({ name = "evidenceNote", label = "Evidence note", hint = EVIDENCE_HINT }: { name?: string; label?: string; hint?: string }) {
  const id = useId();
  return (
    <div className="space-y-1">
      <label htmlFor={id} className="text-xs font-medium">
        {label}
      </label>
      <Textarea id={id} name={name} maxLength={EVIDENCE_NOTE_MAX} className="min-h-16" aria-describedby={`${id}-hint`} />
      <p id={`${id}-hint`} className="text-xs text-muted-foreground">
        {hint}
      </p>
    </div>
  );
}

export function AdminGrantForm() {
  const router = useRouter();
  const [handle, setHandle] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [pending, start] = useTransition();
  const cleaned = handle.replace(/^@/, "").trim();
  const grant = () => {
    start(async () => {
      const result = await adminGrantOperator(handle);
      if (!result.ok) {
        setError(result.error);
        toast.error(result.error);
        return;
      }
      setError(null);
      setConfirming(false);
      setHandle("");
      toast.success(`@${cleaned} is now an operator`);
      router.refresh();
    });
  };
  return (
    <form
      className="max-w-md space-y-2"
      onSubmit={(event) => {
        event.preventDefault();
        if (!cleaned) {
          setError("Enter a profile handle.");
          return;
        }
        setError(null);
        setConfirming(true);
      }}
    >
      <div className="flex gap-2">
        <Input
          value={handle}
          onChange={(event) => setHandle(event.target.value)}
          placeholder="profile handle"
          aria-label="Profile handle"
        />
        <Button type="submit" disabled={pending}>
          {pending ? "Granting…" : "Grant access"}
        </Button>
      </div>
      <AdminConfirmDialog
        open={confirming}
        onOpenChange={setConfirming}
        title={`Grant operations access to @${cleaned}?`}
        body="They can open this console, change verification flags, hide records and grant or revoke other operators. Every change they make is audited."
        confirmLabel="Grant access"
        pending={pending}
        error={error}
        onConfirm={grant}
      />
      {error && !confirming ? (
        <p className="text-xs text-rose-700" role="alert">
          {error}
        </p>
      ) : null}
    </form>
  );
}

export function AdminReviewForm({
  requestId,
  approvable,
  approvalNote,
}: Readonly<{ requestId: string; approvable: boolean; approvalNote?: string | null }>) {
  const router = useRouter();
  const noteId = useId();
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState<"approve" | "decline" | null>(null);
  const [pending, start] = useTransition();
  const run = (approve: boolean) => {
    start(async () => {
      const result = await adminReviewVerification({ requestId, approve, note });
      if (!result.ok) {
        setError(result.error);
        toast.error(result.error);
        return;
      }
      setError(null);
      setConfirming(null);
      toast.success(approve ? "Request approved" : "Request declined");
      router.refresh();
    });
  };
  const noteReady = note.trim().length >= EVIDENCE_NOTE_MIN;
  return (
    <div className="space-y-2">
      <label htmlFor={noteId} className="sr-only">
        Reviewer note
      </label>
      <Textarea
        id={noteId}
        value={note}
        onChange={(event) => setNote(event.target.value)}
        maxLength={1000}
        placeholder={approvable ? "Evidence: what you checked (required to approve)" : "Note for the member (optional)"}
        aria-describedby={`${noteId}-hint`}
        className="min-h-16"
      />
      <p id={`${noteId}-hint`} className="text-xs text-muted-foreground">
        The member can read this note. Keep personal documents and numbers out of it.
      </p>
      {!approvable && approvalNote ? <p className="text-xs text-amber-800">{approvalNote}</p> : null}
      <div className="flex flex-wrap gap-2">
        {approvable ? (
          <Button
            type="button"
            size="sm"
            disabled={pending || !noteReady}
            aria-haspopup="dialog"
            onClick={() => {
              setError(null);
              setConfirming("approve");
            }}
          >
            Approve
          </Button>
        ) : null}
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={pending}
          aria-haspopup="dialog"
          onClick={() => {
            setError(null);
            setConfirming("decline");
          }}
        >
          Decline
        </Button>
      </div>
      <AdminConfirmDialog
        open={confirming !== null}
        onOpenChange={(open) => {
          if (!open) setConfirming(null);
        }}
        title={confirming === "decline" ? "Decline this verification request?" : "Approve this verification request?"}
        body={
          confirming === "decline"
            ? "The request is closed as declined and nothing on the passport changes. The member is told it was declined, with your note."
            : "Approval sets only the matching verified mark on their passport, stores your note as the evidence, and tells the member."
        }
        confirmLabel={confirming === "decline" ? "Decline" : "Approve"}
        destructive={confirming === "decline"}
        pending={pending}
        error={error}
        onConfirm={() => run(confirming === "approve")}
      />
      {error && confirming === null ? (
        <p className="text-xs text-rose-700" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}

/**
 * Record or revoke an organisation's GST or KYC check. Always asks for an
 * evidence note; a GST check may also record the GSTIN, which stays in the
 * operator-only history and is never shown on a public page.
 */
export function AdminOrganisationCheckControl({
  organisationId,
  organisationName,
  check,
  current,
}: Readonly<{ organisationId: string; organisationName: string; check: OrganisationCheck; current: boolean }>) {
  const router = useRouter();
  const noteId = useId();
  const gstinId = useId();
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState("");
  const [gstin, setGstin] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const label = check === "gst" ? "GST" : "KYC";
  const recording = !current;
  const submit = () => {
    start(async () => {
      const result = await adminSetOrganisationCheck(organisationId, check, recording, note, recording && check === "gst" ? gstin : "");
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setError(null);
      setOpen(false);
      setNote("");
      setGstin("");
      toast.success(recording ? `${label} check recorded` : `${label} check revoked`);
      router.refresh();
    });
  };
  return (
    <span className="inline-flex flex-col items-start gap-1">
      <Button
        type="button"
        size="sm"
        variant={recording ? "outline" : "destructive"}
        disabled={pending}
        aria-haspopup="dialog"
        onClick={() => {
          setError(null);
          setOpen(true);
        }}
      >
        {recording ? `Record ${label} check` : `Revoke ${label} check`}
      </Button>
      <AdminConfirmDialog
        open={open}
        onOpenChange={setOpen}
        title={recording ? `Record ${organisationName}'s ${label} check?` : `Revoke ${organisationName}'s ${label} check?`}
        body={
          recording
            ? `The public "${label} verified" mark appears on the brand page immediately. Your evidence note is kept in the operator-only history.`
            : `The public "${label} verified" mark is removed immediately. Say why in the evidence note.`
        }
        confirmLabel={recording ? `Record ${label} check` : `Revoke ${label} check`}
        destructive={!recording}
        pending={pending}
        error={error}
        onConfirm={submit}
        confirmDisabled={note.trim().length < EVIDENCE_NOTE_MIN}
      >
        <div className="space-y-1">
          <label htmlFor={noteId} className="text-sm font-medium">
            Evidence note
          </label>
          <Textarea
            id={noteId}
            value={note}
            onChange={(event) => setNote(event.target.value)}
            maxLength={EVIDENCE_NOTE_MAX}
            className="min-h-20"
            aria-describedby={`${noteId}-hint`}
          />
          <p id={`${noteId}-hint`} className="text-xs text-muted-foreground">
            {EVIDENCE_HINT}
          </p>
        </div>
        {recording && check === "gst" ? (
          <div className="space-y-1">
            <label htmlFor={gstinId} className="text-sm font-medium">
              GSTIN (optional, operator-only)
            </label>
            <Input
              id={gstinId}
              value={gstin}
              onChange={(event) => setGstin(event.target.value)}
              maxLength={20}
              autoComplete="off"
              aria-describedby={`${gstinId}-hint`}
            />
            <p id={`${gstinId}-hint`} className="text-xs text-muted-foreground">
              Stored only in the operator verification history. It never appears on a public page.
            </p>
          </div>
        ) : null}
      </AdminConfirmDialog>
      {error && !open ? (
        <span className="text-xs text-rose-700" role="alert">
          {error}
        </span>
      ) : null}
    </span>
  );
}

const CERT_STATES = ["verified", "pending", "expired", "revoked", "not_submitted", "self_declared"] as const;
const ORG_CRED_STATES = ["verified", "pending", "expired", "not_submitted"] as const;
/**
 * States that change someone's public record; picking one asks for confirmation
 * first. "verified" also asks for an evidence note.
 */
const CONFIRM_STATES: ReadonlySet<string> = new Set(["revoked", "expired", "verified"]);

export function AdminCertificationState({ id, current }: Readonly<{ id: string; current: string }>) {
  return <AdminStateSelect id={id} current={current} options={CERT_STATES} action={adminSetCertificationState} />;
}

export function AdminOrgCredentialState({ id, current }: Readonly<{ id: string; current: string }>) {
  return <AdminStateSelect id={id} current={current} options={ORG_CRED_STATES} action={adminSetOrgCredentialState} />;
}

function AdminStateSelect({
  id,
  current,
  options,
  action,
}: Readonly<{
  id: string;
  current: string;
  options: readonly string[];
  action: (id: string, state: string, evidenceNote?: string) => Promise<{ ok: true } | { ok: false; error: string }>;
}>) {
  const router = useRouter();
  const noteId = useId();
  const [value, setValue] = useState(current);
  const [proposed, setProposed] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const save = (state: string, revertTo?: string) => {
    start(async () => {
      const result = await action(id, state, note);
      if (!result.ok) {
        setError(result.error);
        if (revertTo !== undefined) setValue(revertTo);
        return;
      }
      setError(null);
      setValue(state);
      setProposed(null);
      setNote("");
      toast.success(`Marked ${state.replaceAll("_", " ")}`);
      router.refresh();
    });
  };
  return (
    <div className="space-y-1">
      <select
        className="h-8 rounded-lg border border-input bg-white px-2 text-xs"
        value={proposed ?? value}
        disabled={pending}
        aria-label="Credential state"
        onChange={(event) => {
          const state = event.target.value;
          setError(null);
          if (CONFIRM_STATES.has(state)) {
            setProposed(state);
            return;
          }
          const previous = value;
          setValue(state);
          save(state, previous);
        }}
      >
        {options.map((option) => (
          <option key={option} value={option}>
            {option.replaceAll("_", " ")}
          </option>
        ))}
      </select>
      <AdminConfirmDialog
        open={proposed !== null}
        onOpenChange={(open) => {
          if (!open) setProposed(null);
        }}
        title={`Mark this credential ${proposed ?? ""}?`}
        body={
          proposed === "verified"
            ? "The credential shows as verified on the public record immediately. Record what you checked."
            : "The credential stops showing as current on the public record. You can change the state again later."
        }
        confirmLabel={`Mark ${proposed ?? ""}`}
        destructive={proposed !== "verified"}
        pending={pending}
        error={error}
        confirmDisabled={proposed === "verified" && note.trim().length < EVIDENCE_NOTE_MIN}
        onConfirm={() => {
          if (proposed) save(proposed);
        }}
      >
        <div className="space-y-1">
          <label htmlFor={noteId} className="text-sm font-medium">
            {proposed === "verified" ? "Evidence note" : "Note (optional)"}
          </label>
          <Textarea
            id={noteId}
            value={note}
            onChange={(event) => setNote(event.target.value)}
            maxLength={EVIDENCE_NOTE_MAX}
            className="min-h-16"
            aria-describedby={`${noteId}-hint`}
          />
          <p id={`${noteId}-hint`} className="text-xs text-muted-foreground">
            {EVIDENCE_HINT}
          </p>
        </div>
      </AdminConfirmDialog>
      {error && proposed === null ? (
        <p className="text-xs text-rose-700" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}

export function AdminAiSourceForm({
  organisationId,
  source,
  enabled,
}: {
  organisationId: string;
  source: string;
  enabled: boolean;
}) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <form
      className="space-y-2"
      onSubmit={(event) => {
        event.preventDefault();
        const form = new FormData(event.currentTarget);
        start(async () => {
          const result = await adminSetAiReviewSource(
            organisationId,
            form.get("source") === "google_reviews" ? "google_reviews" : "vantage_forum",
            form.get("enabled") === "on",
          );
          if (!result.ok) setError(result.error);
          else {
            setError(null);
            router.refresh();
          }
        });
      }}
    >
      <select
        name="source"
        defaultValue={source || "vantage_forum"}
        className="h-9 w-full rounded-lg border border-input px-2 text-sm"
        aria-label="AI review source"
      >
        <option value="vantage_forum">Vantage Forum discussions</option>
        <option value="google_reviews">Google Reviews</option>
      </select>
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" name="enabled" defaultChecked={enabled} />
        Show the AI review pulse when enough linked sources exist
      </label>
      <Button type="submit" size="sm" disabled={pending}>
        Save source
      </Button>
      {error ? <p className="text-xs text-rose-700">{error}</p> : null}
    </form>
  );
}

export function AdminForumLinkForm({
  id,
  entityType,
  entityId,
  threadSlug,
  canonicalUrl,
  status,
}: {
  id?: string;
  entityType?: string;
  entityId?: string;
  threadSlug?: string;
  canonicalUrl?: string;
  status?: string;
}) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <form
      className="grid gap-2 md:grid-cols-2"
      onSubmit={(event) => {
        event.preventDefault();
        const form = new FormData(event.currentTarget);
        const nextStatus = form.get("status");
        start(async () => {
          const result = await adminSaveForumLink({
            id,
            entityType: String(form.get("entityType") ?? ""),
            entityId: String(form.get("entityId") ?? ""),
            threadSlug: String(form.get("threadSlug") ?? ""),
            canonicalUrl: String(form.get("canonicalUrl") ?? ""),
            status: nextStatus === "active" || nextStatus === "failed" ? nextStatus : "pending",
          });
          if (!result.ok) setError(result.error);
          else {
            setError(null);
            router.refresh();
          }
        });
      }}
    >
      <Input name="entityType" defaultValue={entityType} placeholder="service_brand | product_brand | product" aria-label="Entity type" />
      <Input name="entityId" defaultValue={entityId} placeholder="Entity UUID" aria-label="Entity id" />
      <Input name="threadSlug" defaultValue={threadSlug} placeholder="Vantage thread slug" aria-label="Thread slug" />
      <Input name="canonicalUrl" defaultValue={canonicalUrl} placeholder="https://vantage.withtatva.ai/forums/…" aria-label="Canonical URL" />
      <select name="status" defaultValue={status ?? "pending"} className="h-10 rounded-lg border border-input px-2 text-sm" aria-label="Status">
        <option value="pending">pending</option>
        <option value="active">active</option>
        <option value="failed">failed</option>
      </select>
      <Button type="submit" disabled={pending}>
        {id ? "Update mapping" : "Add mapping"}
      </Button>
      {error ? <p className="text-xs text-rose-700 md:col-span-2">{error}</p> : null}
    </form>
  );
}

export function AdminMintCredentialForm() {
  const router = useRouter();
  const [token, setToken] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <form
      className="space-y-2"
      onSubmit={(event) => {
        event.preventDefault();
        const form = new FormData(event.currentTarget);
        start(async () => {
          const result = await adminMintCredential(String(form.get("name") ?? ""), form.get("kind") === "read" ? "read" : "write");
          if (!result.ok) setError(result.error);
          else {
            setError(null);
            setToken("token" in result ? result.token ?? null : null);
            router.refresh();
          }
        });
      }}
    >
      <Input name="name" placeholder="Credential name" aria-label="Credential name" />
      <select name="kind" className="h-10 w-full rounded-lg border border-input px-2 text-sm" aria-label="Scope">
        <option value="write">Write (hubs, drafts, links)</option>
        <option value="read">Read (hubs, threads, summaries)</option>
      </select>
      <Button type="submit" disabled={pending}>
        Mint credential
      </Button>
      {token ? (
        <p className="break-all rounded-lg bg-muted p-3 text-xs">
          Copy now. The plaintext token is not stored: {token}
        </p>
      ) : null}
      {error ? <p className="text-xs text-rose-700">{error}</p> : null}
    </form>
  );
}

function AdminFormError({ error }: { error: string | null }) {
  if (!error) return null;
  return (
    <p className="text-xs text-rose-700" role="alert">
      {error}
    </p>
  );
}

export function AdminOrganisationMediaForm({
  organisationId,
  coverPath,
  logoPath,
  website,
  categoryLabel,
  servingRegions,
}: {
  organisationId: string;
  coverPath?: string | null;
  logoPath?: string | null;
  website?: string | null;
  categoryLabel?: string | null;
  servingRegions?: string | null;
}) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <form
      className="grid gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        const form = new FormData(event.currentTarget);
        start(async () => {
          const result = await adminSetOrganisationMedia(organisationId, {
            coverPath: String(form.get("coverPath") ?? ""),
            logoPath: String(form.get("logoPath") ?? ""),
            website: String(form.get("website") ?? ""),
            categoryLabel: String(form.get("categoryLabel") ?? ""),
            servingRegions: String(form.get("servingRegions") ?? ""),
          });
          if (!result.ok) setError(result.error);
          else {
            setError(null);
            router.refresh();
          }
        });
      }}
    >
      <AdminMediaField name="coverPath" label="Cover photo" defaultValue={coverPath} placeholder="https://… cover photo" />
      <AdminMediaField name="logoPath" label="Logo" defaultValue={logoPath} placeholder="https://… logo" />
      <Input name="website" defaultValue={website ?? ""} placeholder="https:// brand website" aria-label="Website" inputMode="url" />
      <Input name="categoryLabel" defaultValue={categoryLabel ?? ""} placeholder="Category label" aria-label="Category label" />
      <Input name="servingRegions" defaultValue={servingRegions ?? ""} placeholder="Serving regions" aria-label="Serving regions" />
      <Button type="submit" size="sm" disabled={pending}>
        Save brand media
      </Button>
      <AdminFormError error={error} />
    </form>
  );
}

export function AdminProfileMediaForm({
  profileId,
  avatarPath,
  coverPath,
  website,
}: {
  profileId: string;
  avatarPath?: string | null;
  coverPath?: string | null;
  website?: string | null;
}) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <form
      className="grid gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        const form = new FormData(event.currentTarget);
        start(async () => {
          const result = await adminSetProfileMedia(profileId, {
            avatarPath: String(form.get("avatarPath") ?? ""),
            coverPath: String(form.get("coverPath") ?? ""),
            website: String(form.get("website") ?? ""),
          });
          if (!result.ok) setError(result.error);
          else {
            setError(null);
            router.refresh();
          }
        });
      }}
    >
      <AdminMediaField name="avatarPath" label="Portrait" defaultValue={avatarPath} placeholder="https://… portrait" />
      <AdminMediaField name="coverPath" label="Cover photo" defaultValue={coverPath} placeholder="https://… cover" />
      <Input name="website" defaultValue={website ?? ""} placeholder="https:// personal or studio site" aria-label="Website" inputMode="url" />
      <Button type="submit" size="sm" disabled={pending}>
        Save photos and website
      </Button>
      <AdminFormError error={error} />
    </form>
  );
}

export function AdminProjectMediaForm({
  projectId,
  coverImageUrl,
  youtubeUrl,
  qcNotes,
  testimonial,
  valueLabel,
}: {
  projectId: string;
  coverImageUrl?: string | null;
  youtubeUrl?: string | null;
  qcNotes?: string | null;
  testimonial?: string | null;
  valueLabel?: string | null;
}) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <form
      className="grid gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        const form = new FormData(event.currentTarget);
        start(async () => {
          const result = await adminSetProjectMedia(projectId, {
            coverImageUrl: String(form.get("coverImageUrl") ?? ""),
            youtubeUrl: String(form.get("youtubeUrl") ?? ""),
            qcNotes: String(form.get("qcNotes") ?? ""),
            testimonial: String(form.get("testimonial") ?? ""),
            valueLabel: String(form.get("valueLabel") ?? ""),
            evidenceNote: String(form.get("evidenceNote") ?? ""),
          });
          if (!result.ok) setError(result.error);
          else {
            setError(null);
            router.refresh();
          }
        });
      }}
    >
      <AdminMediaField name="coverImageUrl" label="Project cover" defaultValue={coverImageUrl} placeholder="https://… project cover" />
      <AdminMediaField name="youtubeUrl" label="Walkthrough video" kind="video" defaultValue={youtubeUrl} />
      <Input name="valueLabel" defaultValue={valueLabel ?? ""} placeholder="Value label" aria-label="Value label" />
      <Textarea name="qcNotes" defaultValue={qcNotes ?? ""} placeholder="QC notes" className="min-h-16" aria-label="QC notes" maxLength={2000} />
      <Textarea
        name="testimonial"
        defaultValue={testimonial ?? ""}
        placeholder="Client note (shown as recorded by TatvaOps operations, not as a customer quote)"
        className="min-h-16"
        aria-label="Client note"
        maxLength={1000}
      />
      <EvidenceField label="Evidence note (required when the client note or QC notes change)" />
      <Button type="submit" size="sm" disabled={pending}>
        Save project media
      </Button>
      <AdminFormError error={error} />
    </form>
  );
}

export function AdminProductForm({
  organisationId,
  product,
}: {
  organisationId: string;
  product?: {
    id: string;
    slug: string;
    name: string;
    application_family: string;
    category: string | null;
    description: string | null;
    photo_url: string | null;
    youtube_url?: string | null;
    indicative_price_label: string | null;
  };
}) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <form
      className="grid gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        const form = new FormData(event.currentTarget);
        start(async () => {
          const result = await adminSaveBrandProduct({
            id: product?.id,
            organisationId,
            slug: String(form.get("slug") ?? ""),
            name: String(form.get("name") ?? ""),
            applicationFamily: String(form.get("applicationFamily") ?? ""),
            category: String(form.get("category") ?? ""),
            description: String(form.get("description") ?? ""),
            photoUrl: String(form.get("photoUrl") ?? ""),
            youtubeUrl: String(form.get("youtubeUrl") ?? ""),
            priceLabel: String(form.get("priceLabel") ?? ""),
          });
          if (!result.ok) setError(result.error);
          else {
            setError(null);
            router.refresh();
          }
        });
      }}
    >
      <Input name="name" defaultValue={product?.name ?? ""} placeholder="Product name" aria-label="Product name" />
      <Input name="slug" defaultValue={product?.slug ?? ""} placeholder="slug" aria-label="Product slug" />
      <Input name="applicationFamily" defaultValue={product?.application_family ?? ""} placeholder="Application family" aria-label="Application family" />
      <Input name="category" defaultValue={product?.category ?? ""} placeholder="Category" aria-label="Category" />
      <AdminMediaField name="photoUrl" label="Product photo" defaultValue={product?.photo_url} placeholder="https://… product photo" />
      <AdminMediaField name="youtubeUrl" label="Product video or link" kind="video" defaultValue={product?.youtube_url} />
      <Input name="priceLabel" defaultValue={product?.indicative_price_label ?? ""} placeholder="Indicative price" aria-label="Indicative price" />
      <Textarea name="description" defaultValue={product?.description ?? ""} placeholder="Description" className="min-h-16" aria-label="Description" />
      <Button type="submit" size="sm" disabled={pending}>
        {product ? "Update product" : "Add product"}
      </Button>
      <AdminFormError error={error} />
    </form>
  );
}

/**
 * Operator note for a brand page. Shown publicly as "Operator note, written by
 * TatvaOps operations, not AI-generated and not a customer review", with no
 * source count. The console cannot write an AI summary.
 */
export function AdminOperatorNoteForm({ organisationId, summary }: { organisationId: string; summary?: string | null }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <form
      className="grid gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        const form = new FormData(event.currentTarget);
        runForm(start, setError, router, () =>
          adminSaveOperatorNote(organisationId, String(form.get("summary") ?? ""), String(form.get("evidenceNote") ?? "")),
        );
      }}
    >
      <Textarea
        name="summary"
        defaultValue={summary ?? ""}
        maxLength={1200}
        placeholder="What TatvaOps operations wants buyers to know. Do not paraphrase reviews as if a model summarised them."
        className="min-h-24"
        aria-label="Operator note"
      />
      <EvidenceField />
      <Button type="submit" size="sm" disabled={pending}>
        Save operator note
      </Button>
      <AdminFormError error={error} />
    </form>
  );
}

export function AdminProductUseForm({
  products,
  projects,
}: {
  products: { id: string; name: string }[];
  projects: { id: string; name: string }[];
}) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  if (products.length === 0 || projects.length === 0) {
    return <p className="text-sm text-muted-foreground">Add a product and a linked project before recording application proof.</p>;
  }
  return (
    <form
      className="grid gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        const form = new FormData(event.currentTarget);
        start(async () => {
          const result = await adminLinkProductProject({
            productId: String(form.get("productId") ?? ""),
            projectId: String(form.get("projectId") ?? ""),
            application: String(form.get("application") ?? ""),
            location: String(form.get("location") ?? ""),
            useConfirmed: form.get("useConfirmed") === "on",
            evidenceNote: String(form.get("evidenceNote") ?? ""),
          });
          if (!result.ok) setError(result.error);
          else {
            setError(null);
            router.refresh();
          }
        });
      }}
    >
      <select name="productId" className="h-10 rounded-lg border border-input px-2 text-sm" aria-label="Product">
        {products.map((product) => (
          <option key={product.id} value={product.id}>
            {product.name}
          </option>
        ))}
      </select>
      <select name="projectId" className="h-10 rounded-lg border border-input px-2 text-sm" aria-label="Project">
        {projects.map((project) => (
          <option key={project.id} value={project.id}>
            {project.name}
          </option>
        ))}
      </select>
      <Input name="application" placeholder="Application" aria-label="Application" />
      <Input name="location" placeholder="Location on project" aria-label="Location" />
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" name="useConfirmed" />
        Use confirmed by TatvaOps (shows as verified)
      </label>
      <EvidenceField />
      <Button type="submit" size="sm" disabled={pending}>
        Link product to project
      </Button>
      <AdminFormError error={error} />
    </form>
  );
}

function runForm(
  start: ReturnType<typeof useTransition>[1],
  setError: (value: string | null) => void,
  router: ReturnType<typeof useRouter>,
  action: () => Promise<{ ok: true } | { ok: false; error: string }>,
) {
  start(async () => {
    const result = await action();
    if (!result.ok) setError(result.error);
    else {
      setError(null);
      router.refresh();
    }
  });
}

export function AdminPassportKindForm({ organisationId, current }: { organisationId: string; current?: string | null }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <form
      className="flex flex-wrap gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        const kind = String(new FormData(event.currentTarget).get("kind"));
        runForm(start, setError, router, () =>
          adminSetPassportKind(organisationId, kind === "product_brand" || kind === "other" ? kind : "service_brand"),
        );
      }}
    >
      <select name="kind" defaultValue={current ?? "other"} className="h-10 rounded-lg border border-input px-2 text-sm" aria-label="Passport kind">
        <option value="service_brand">Service brand</option>
        <option value="product_brand">Product brand</option>
        <option value="other">Other company</option>
      </select>
      <Button type="submit" size="sm" disabled={pending}>
        Save kind
      </Button>
      <AdminFormError error={error} />
    </form>
  );
}

export function AdminPerformanceForm({
  organisationId,
  onTimePct,
  qualityRating,
  completedProjects,
  ongoingProjects,
}: {
  organisationId: string;
  onTimePct?: number | null;
  qualityRating?: number | null;
  completedProjects?: number | null;
  ongoingProjects?: number | null;
}) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <form
      className="grid gap-2 sm:grid-cols-2"
      onSubmit={(event) => {
        event.preventDefault();
        const form = new FormData(event.currentTarget);
        runForm(start, setError, router, () =>
          adminSavePerformance(organisationId, {
            onTimePct: String(form.get("onTimePct") ?? ""),
            qualityRating: String(form.get("qualityRating") ?? ""),
            completedProjects: String(form.get("completedProjects") ?? ""),
            ongoingProjects: String(form.get("ongoingProjects") ?? ""),
            evidenceNote: String(form.get("evidenceNote") ?? ""),
          }),
        );
      }}
    >
      <Input name="onTimePct" type="number" min={0} max={100} step="0.1" defaultValue={onTimePct ?? ""} placeholder="On-time %" aria-label="On-time percent" />
      <Input name="qualityRating" type="number" min={0} max={5} step="0.1" defaultValue={qualityRating ?? ""} placeholder="Quality / 5" aria-label="Quality rating" />
      <Input name="completedProjects" type="number" min={0} step={1} defaultValue={completedProjects ?? ""} placeholder="Completed projects" aria-label="Completed projects" />
      <Input name="ongoingProjects" type="number" min={0} step={1} defaultValue={ongoingProjects ?? ""} placeholder="Ongoing projects" aria-label="Ongoing projects" />
      <div className="sm:col-span-2">
        <EvidenceField hint={`Where the figures come from (for example handover certificates seen). Public pages label them "Recorded by TatvaOps operations, not independently verified". ${EVIDENCE_HINT}`} />
      </div>
      <Button type="submit" size="sm" disabled={pending} className="sm:col-span-2">
        Save performance
      </Button>
      <AdminFormError error={error} />
    </form>
  );
}

export function AdminStrengthForm({ organisationId }: { organisationId: string }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <form
      className="grid gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        const form = new FormData(event.currentTarget);
        runForm(start, setError, router, () =>
          adminSaveStrength(
            organisationId,
            String(form.get("title") ?? ""),
            String(form.get("metric") ?? ""),
            String(form.get("body") ?? ""),
            String(form.get("evidenceNote") ?? ""),
          ),
        );
      }}
    >
      <Input name="title" placeholder="Strength title" aria-label="Strength title" />
      <Input name="metric" placeholder="Metric label" aria-label="Metric label" />
      <Textarea name="body" placeholder="Why this is public evidence" className="min-h-16" aria-label="Strength body" maxLength={600} />
      <EvidenceField />
      <Button type="submit" size="sm" disabled={pending}>
        Add strength
      </Button>
      <AdminFormError error={error} />
    </form>
  );
}

export function AdminVideoForm({ organisationId }: { organisationId: string }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <form
      className="grid gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        const form = new FormData(event.currentTarget);
        runForm(start, setError, router, () =>
          adminSaveVideo(organisationId, String(form.get("title") ?? ""), String(form.get("youtubeUrl") ?? ""), String(form.get("duration") ?? "")),
        );
      }}
    >
      <Input name="title" placeholder="Showreel title" aria-label="Video title" />
      <AdminMediaField name="youtubeUrl" label="Walkthrough video" kind="video" />
      <Input name="duration" placeholder="Duration" aria-label="Duration" />
      <Button type="submit" size="sm" disabled={pending}>
        Add video
      </Button>
      <AdminFormError error={error} />
    </form>
  );
}

export function AdminPortfolioForm({
  profileId,
  projects,
}: {
  profileId: string;
  projects: { id: string; name: string }[];
}) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <form
      className="grid gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        const form = new FormData(event.currentTarget);
        runForm(start, setError, router, () =>
          adminSavePortfolioItem(profileId, {
            imageUrl: String(form.get("imageUrl") ?? ""),
            caption: String(form.get("caption") ?? ""),
            workCategory: String(form.get("workCategory") ?? ""),
            location: String(form.get("location") ?? ""),
            projectId: String(form.get("projectId") ?? ""),
          }),
        );
      }}
    >
      <AdminMediaField name="imageUrl" label="Work photo" placeholder="https://… work photo" />
      <Input name="caption" placeholder="Caption" aria-label="Caption" />
      <Input name="workCategory" placeholder="Category" aria-label="Work category" />
      <Input name="location" placeholder="Location" aria-label="Location" />
      <select name="projectId" className="h-10 rounded-lg border border-input px-2 text-sm" aria-label="Linked project">
        <option value="">No linked project</option>
        {projects.map((project) => (
          <option key={project.id} value={project.id}>
            {project.name}
          </option>
        ))}
      </select>
      <Button type="submit" size="sm" disabled={pending}>
        Add work photo
      </Button>
      <AdminFormError error={error} />
    </form>
  );
}

export function AdminSupervisorReviewForm({ profileId }: { profileId: string }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <form
      className="grid gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        const form = new FormData(event.currentTarget);
        runForm(start, setError, router, () =>
          adminSaveSupervisorReview(profileId, {
            reviewerName: String(form.get("reviewerName") ?? ""),
            designation: String(form.get("designation") ?? ""),
            companyName: String(form.get("companyName") ?? ""),
            body: String(form.get("body") ?? ""),
            rating: String(form.get("rating") ?? ""),
            relationshipConfirmed: form.get("relationshipConfirmed") === "on",
            evidenceNote: String(form.get("evidenceNote") ?? ""),
          }),
        );
      }}
    >
      <Input name="reviewerName" placeholder="Reviewer name" aria-label="Reviewer name" />
      <Input name="designation" placeholder="Designation" aria-label="Designation" />
      <Input name="companyName" placeholder="Company" aria-label="Company" />
      <Input name="rating" type="number" min={0} max={5} step="0.1" placeholder="Rating / 5" aria-label="Rating" />
      <Textarea name="body" placeholder="What the supervisor said (shown as recorded by TatvaOps operations)" className="min-h-16" aria-label="Review body" maxLength={1000} />
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" name="relationshipConfirmed" />
        Working relationship confirmed by TatvaOps (shows as verified relationship)
      </label>
      <EvidenceField hint={`How you heard this from the supervisor and how the relationship was confirmed. ${EVIDENCE_HINT}`} />
      <Button type="submit" size="sm" disabled={pending}>
        Add supervisor review
      </Button>
      <AdminFormError error={error} />
    </form>
  );
}

export function AdminSkillFactForm({ profileId }: { profileId: string }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <form
      className="grid gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        const form = new FormData(event.currentTarget);
        runForm(start, setError, router, () =>
          adminSaveSkillFact(profileId, {
            skillName: String(form.get("skillName") ?? ""),
            years: String(form.get("years") ?? ""),
            verifiedProjects: String(form.get("verifiedProjects") ?? ""),
            tools: String(form.get("tools") ?? ""),
            evidenceNote: String(form.get("evidenceNote") ?? ""),
          }),
        );
      }}
    >
      <Input name="skillName" placeholder="Skill name" aria-label="Skill name" />
      <Input name="years" type="number" min={0} max={80} step="0.5" placeholder="Years" aria-label="Years" />
      <Input name="verifiedProjects" type="number" min={0} step={1} placeholder="Verified projects" aria-label="Verified projects" />
      <Input name="tools" placeholder="Tools, comma separated" aria-label="Tools" />
      <EvidenceField hint={`Which projects were checked and how. ${EVIDENCE_HINT}`} />
      <Button type="submit" size="sm" disabled={pending}>
        Add skill fact
      </Button>
      <AdminFormError error={error} />
    </form>
  );
}

export function AdminContributorForm({
  projects,
  people,
}: {
  projects: { id: string; name: string }[];
  people: { id: string; full_name: string }[];
}) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  if (projects.length === 0 || people.length === 0) {
    return <p className="text-sm text-muted-foreground">Need a project and a person before naming someone on delivered work.</p>;
  }
  return (
    <form
      className="grid gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        const form = new FormData(event.currentTarget);
        runForm(start, setError, router, () =>
          adminAddProjectContributor(String(form.get("projectId") ?? ""), String(form.get("profileId") ?? ""), String(form.get("role") ?? "")),
        );
      }}
    >
      <select name="projectId" className="h-10 rounded-lg border border-input px-2 text-sm" aria-label="Project">
        {projects.map((project) => (
          <option key={project.id} value={project.id}>
            {project.name}
          </option>
        ))}
      </select>
      <select name="profileId" className="h-10 rounded-lg border border-input px-2 text-sm" aria-label="Person">
        {people.map((person) => (
          <option key={person.id} value={person.id}>
            {person.full_name}
          </option>
        ))}
      </select>
      <Input name="role" placeholder="Role on this project" aria-label="Role" maxLength={80} />
      <p className="text-xs text-muted-foreground">
        The person is notified and stays off the project and brand pages until they accept.
      </p>
      <Button type="submit" size="sm" disabled={pending}>
        Name on project
      </Button>
      <AdminFormError error={error} />
    </form>
  );
}
