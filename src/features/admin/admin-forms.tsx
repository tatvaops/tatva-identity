"use client";

import { useId, useState, useTransition, type ComponentProps } from "react";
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
import { AdminInput, AdminSelect, AdminTextarea, adminCheckRow, adminFormGrid, adminSpan, adminSubmit } from "@/features/admin/admin-field";
import { AdminConfirmDialog } from "@/features/admin/admin-confirm";
import { EVIDENCE_NOTE_MAX, EVIDENCE_NOTE_MIN, type OrganisationCheck } from "@/features/admin/admin-trust";
import type { AdminForumTarget, AdminForumTargetList, AdminForumTargetType } from "@/lib/admin/data";
import { CREDENTIAL_STATE_LABEL } from "@/lib/domain/credentials";
import { labelFor } from "@/lib/domain/humanize";
import { credentialStateLabel } from "@/lib/domain/org-config";

const EVIDENCE_HINT = `What you checked and against which record (at least ${EVIDENCE_NOTE_MIN} characters). Kept in the operator audit log, never shown publicly. No Aadhaar, bank or medical details.`;

/** 44px with 16px text on phones (a tap target, and no zoom on focus), compact from sm. */
const phoneControl = "h-11 text-base sm:h-9 sm:text-sm";

/** Evidence note field for operator forms that create or change trust evidence. */
function EvidenceField({ name = "evidenceNote", label = "Evidence note", hint = EVIDENCE_HINT }: { name?: string; label?: string; hint?: string }) {
  return <AdminTextarea name={name} label={label} hint={hint} maxLength={EVIDENCE_NOTE_MAX} className="min-h-16" wrapClassName={adminSpan} />;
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
          className={phoneControl}
        />
        <Button type="submit" disabled={pending} className="h-11 shrink-0 sm:h-9">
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
  // In the verifications table this fills the action column: text-left keeps the label and hint left-aligned,
  // and data-admin-cell-align tells AdminTable to align the Review header with them.
  return (
    <div className="space-y-2 text-left" data-admin-cell-align="start">
      <label htmlFor={noteId} className="block text-xs font-medium text-foreground">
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
            className="h-11 sm:h-8"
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
          className="h-11 sm:h-8"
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
        className="h-11 sm:h-8"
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
              className={phoneControl}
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

/** A person credential's state in the words their passport and /trust use ("Not submitted"), never the stored key. */
function credentialStateText(state: string): string {
  return labelFor(CREDENTIAL_STATE_LABEL, state);
}

export function AdminCertificationState({ id, current }: Readonly<{ id: string; current: string }>) {
  return (
    <AdminStateSelect
      id={id}
      current={current}
      options={CERT_STATES}
      action={adminSetCertificationState}
      stateLabel={credentialStateText}
    />
  );
}

/** An organisation credential's states read as its public page and the owner's edit page show them ("Awaiting check"). */
export function AdminOrgCredentialState({ id, current }: Readonly<{ id: string; current: string }>) {
  return (
    <AdminStateSelect
      id={id}
      current={current}
      options={ORG_CRED_STATES}
      action={adminSetOrgCredentialState}
      stateLabel={credentialStateLabel}
    />
  );
}

function AdminStateSelect({
  id,
  current,
  options,
  action,
  stateLabel,
}: Readonly<{
  id: string;
  current: string;
  options: readonly string[];
  action: (id: string, state: string, evidenceNote?: string) => Promise<{ ok: true } | { ok: false; error: string }>;
  /** The words for a stored state, as the record's public page shows it. */
  stateLabel: (state: string) => string;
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
      toast.success(`Marked ${stateLabel(state).toLowerCase()}`);
      router.refresh();
    });
  };
  return (
    <div className="space-y-1">
      <select
        className="h-11 rounded-lg border border-input bg-white px-2 text-base sm:h-8 sm:text-xs"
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
            {stateLabel(option)}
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
      className="grid gap-4"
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
            toast.success("Review source saved");
            router.refresh();
          }
        });
      }}
    >
      <AdminSelect name="source" defaultValue={source || "vantage_forum"} label="Review source" wrapClassName="sm:max-w-sm">
        <option value="vantage_forum">Vantage Forum discussions</option>
        <option value="google_reviews">Google Reviews</option>
      </AdminSelect>
      <label className={adminCheckRow}>
        <input type="checkbox" name="enabled" defaultChecked={enabled} className="size-4 shrink-0" />
        Show the AI review pulse when enough linked sources exist
      </label>
      <Button type="submit" disabled={pending} className={adminSubmit}>
        Save source
      </Button>
      <AdminFormError error={error} />
    </form>
  );
}

/** The kinds a forum mapping points at, as the public Forums page lists them. The stored values never change. */
const FORUM_TARGET_TYPES: ReadonlyArray<{
  value: AdminForumTargetType;
  label: string;
  choose: string;
  none: string;
  /** The ID field's hint when there are more records of this kind than the form lists. */
  tooMany: string;
}> = [
  {
    value: "service_brand",
    label: "Service brand",
    choose: "Choose a service brand",
    none: "No service brands are listed yet.",
    tooMany: "There are more brands than this form can list. Paste the brand's ID, the last part of its page address in Organisations.",
  },
  {
    value: "product_brand",
    label: "Product brand",
    choose: "Choose a product brand",
    none: "No product brands are listed yet.",
    tooMany: "There are more brands than this form can list. Paste the brand's ID, the last part of its page address in Organisations.",
  },
  {
    value: "product",
    label: "Product",
    choose: "Choose a product",
    none: "No products are listed yet.",
    tooMany: "There are more products than this form can list. Paste the product's ID.",
  },
];

function isForumTargetType(value: unknown): value is AdminForumTargetType {
  return value === "service_brand" || value === "product_brand" || value === "product";
}

/** A brand or product as the picker lists it: a product with its brand, hidden and demonstration records marked. */
function forumTargetLabel(target: AdminForumTarget) {
  const name = target.brandName ? `${target.name} · ${target.brandName}` : target.name;
  const notes = [target.hidden ? "hidden" : null, target.demo ? "demo" : null].filter(Boolean);
  return notes.length > 0 ? `${name} (${notes.join(", ")})` : name;
}

export function AdminForumLinkForm({
  id,
  entityType,
  entityId,
  entityName,
  threadSlug,
  canonicalUrl,
  status,
  targets,
}: {
  id?: string;
  entityType?: string;
  entityId?: string;
  /** The saved brand or product's name, so it stays selectable when its list does not hold it. */
  entityName?: string | null;
  threadSlug?: string;
  canonicalUrl?: string;
  status?: string;
  /** What a mapping can point at. When a list could not be read, or has too many records to show, the record is asked for by ID. */
  targets: Readonly<Record<AdminForumTargetType, AdminForumTargetList>>;
}) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const savedType = isForumTargetType(entityType) ? entityType : "service_brand";
  const [type, setType] = useState<AdminForumTargetType>(savedType);
  const [entity, setEntity] = useState(entityId ?? "");
  const kind = FORUM_TARGET_TYPES.find((item) => item.value === type) ?? FORUM_TARGET_TYPES[0];
  const list = targets[type];
  const options = Array.isArray(list) ? list : null;
  // The saved record stays selectable even when the list for its type does not hold it.
  const savedOption =
    entityId && type === savedType && options && !options.some((target) => target.id === entityId)
      ? { id: entityId, label: entityName ?? `Saved record ${entityId.slice(0, 8)}` }
      : null;
  const noChoices = options !== null && options.length === 0 && !savedOption;
  return (
    <form
      className={adminFormGrid}
      onSubmit={(event) => {
        event.preventDefault();
        const target = event.currentTarget;
        const form = new FormData(target);
        const nextStatus = form.get("status");
        start(async () => {
          const result = await adminSaveForumLink({
            id,
            entityType: String(form.get("entityType") ?? ""),
            entityId: String(form.get("entityId") ?? "").trim(),
            threadSlug: String(form.get("threadSlug") ?? ""),
            canonicalUrl: String(form.get("canonicalUrl") ?? ""),
            status: nextStatus === "active" || nextStatus === "failed" ? nextStatus : "pending",
          });
          if (!result.ok) setError(result.error);
          else {
            setError(null);
            toast.success(id ? "Mapping updated" : "Mapping added");
            // The blank "Add mapping" form is cleared so a second press cannot add the same mapping again.
            if (!id) {
              target.reset();
              setType("service_brand");
              setEntity("");
            }
            router.refresh();
          }
        });
      }}
    >
      <AdminSelect
        name="entityType"
        label="Type"
        value={type}
        onChange={(event) => {
          const next = event.target.value;
          if (!isForumTargetType(next)) return;
          setType(next);
          setEntity(next === savedType ? (entityId ?? "") : "");
        }}
      >
        {FORUM_TARGET_TYPES.map((item) => (
          <option key={item.value} value={item.value}>
            {item.label}
          </option>
        ))}
      </AdminSelect>
      {options ? (
        <AdminSelect
          name="entityId"
          label={kind.label}
          value={entity}
          onChange={(event) => setEntity(event.target.value)}
          required
          hint={noChoices ? kind.none : undefined}
        >
          <option value="" disabled>
            {kind.choose}
          </option>
          {savedOption ? <option value={savedOption.id}>{savedOption.label}</option> : null}
          {options.map((target) => (
            <option key={target.id} value={target.id}>
              {forumTargetLabel(target)}
            </option>
          ))}
        </AdminSelect>
      ) : (
        <AdminInput
          name="entityId"
          label={`${kind.label} ID`}
          value={entity}
          onChange={(event) => setEntity(event.target.value)}
          required
          autoComplete="off"
          spellCheck={false}
          hint={list === "too_many" ? kind.tooMany : "The list could not be loaded. Paste the record's ID, or reload to try again."}
        />
      )}
      <AdminInput
        name="threadSlug"
        label="Thread slug"
        optional
        defaultValue={threadSlug}
        autoComplete="off"
        spellCheck={false}
        hint="Letters, numbers and hyphens, as in the thread's address on Vantage Forums."
      />
      <AdminInput
        name="canonicalUrl"
        label="Thread URL"
        optional
        defaultValue={canonicalUrl}
        placeholder="https://vantage.withtatva.ai/forums/…"
        inputMode="url"
        autoComplete="off"
      />
      <AdminSelect name="status" label="Status" defaultValue={status ?? "pending"}>
        <option value="pending">Pending</option>
        <option value="active">Active</option>
        <option value="failed">Failed</option>
      </AdminSelect>
      <Button type="submit" disabled={pending || noChoices} className={`${adminSubmit} ${adminSpan}`}>
        {id ? "Update mapping" : "Add mapping"}
      </Button>
      <AdminFormError error={error} />
    </form>
  );
}

/**
 * A saved mapping's edit form, mounted only once an operator opens it: each form lists every brand or product of its
 * kind, so a form in every saved card would repeat those lists across the page. Once opened it stays mounted while
 * hidden, so what was typed in it is kept.
 */
export function AdminForumLinkEditor(props: ComponentProps<typeof AdminForumLinkForm>) {
  const formId = useId();
  const [open, setOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  return (
    <div>
      <Button
        type="button"
        size="sm"
        variant="outline"
        className="h-11 sm:h-8"
        aria-expanded={open}
        aria-controls={mounted ? formId : undefined}
        onClick={() => {
          setMounted(true);
          setOpen((value) => !value);
        }}
      >
        {open ? "Hide edit form" : "Edit mapping"}
      </Button>
      {mounted ? (
        <div id={formId} hidden={!open} className="mt-3">
          <AdminForumLinkForm {...props} />
        </div>
      ) : null}
    </div>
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
        const target = event.currentTarget;
        const form = new FormData(target);
        start(async () => {
          const result = await adminMintCredential(String(form.get("name") ?? ""), form.get("kind") === "read" ? "read" : "write");
          if (!result.ok) setError(result.error);
          else {
            setError(null);
            setToken("token" in result ? result.token ?? null : null);
            toast.success("Credential minted", { description: "Copy the token now. It is not shown again." });
            // Cleared so a second press cannot mint a duplicate by accident. The token stays on screen.
            target.reset();
            router.refresh();
          }
        });
      }}
    >
      <Input name="name" placeholder="Credential name" aria-label="Credential name" className={phoneControl} />
      <select name="kind" className={`w-full rounded-lg border border-input px-2 ${phoneControl}`} aria-label="Scope">
        <option value="write">Write (hubs, drafts, links)</option>
        <option value="read">Read (hubs, threads, summaries)</option>
      </select>
      <Button type="submit" disabled={pending} className={adminSubmit}>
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
    <p className="text-xs text-rose-700 sm:col-span-2" role="alert">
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
      className={adminFormGrid}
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
            toast.success("Brand media saved");
            router.refresh();
          }
        });
      }}
    >
      <AdminMediaField name="coverPath" label="Cover photo" defaultValue={coverPath} placeholder="https://… cover photo" />
      <AdminMediaField name="logoPath" label="Logo" defaultValue={logoPath} placeholder="https://… logo" />
      <AdminInput name="website" label="Website" optional defaultValue={website ?? ""} placeholder="https://" inputMode="url" wrapClassName={adminSpan} />
      <AdminInput name="categoryLabel" label="Category label" optional defaultValue={categoryLabel ?? ""} />
      <AdminInput name="servingRegions" label="Serving regions" optional defaultValue={servingRegions ?? ""} />
      <Button type="submit" disabled={pending} className={`${adminSubmit} ${adminSpan}`}>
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
      className="grid gap-4"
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
            toast.success("Photos and website saved");
            router.refresh();
          }
        });
      }}
    >
      <AdminMediaField name="avatarPath" label="Portrait" defaultValue={avatarPath} placeholder="https://… portrait" />
      <AdminMediaField name="coverPath" label="Cover photo" defaultValue={coverPath} placeholder="https://… cover" />
      <AdminInput name="website" label="Website" optional defaultValue={website ?? ""} placeholder="https://" inputMode="url" />
      <Button type="submit" disabled={pending} className={adminSubmit}>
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
      className={adminFormGrid}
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
            toast.success("Project media saved");
            router.refresh();
          }
        });
      }}
    >
      <div className={adminSpan}>
        <AdminMediaField name="coverImageUrl" label="Project cover" defaultValue={coverImageUrl} placeholder="https://… project cover" />
      </div>
      <div className={adminSpan}>
        <AdminMediaField name="youtubeUrl" label="Walkthrough video" kind="video" defaultValue={youtubeUrl} />
      </div>
      <AdminInput name="valueLabel" label="Value label" optional defaultValue={valueLabel ?? ""} wrapClassName={adminSpan} />
      <AdminTextarea name="qcNotes" label="QC notes" optional defaultValue={qcNotes ?? ""} className="min-h-16" maxLength={2000} wrapClassName={adminSpan} />
      <AdminTextarea
        name="testimonial"
        label="Client note"
        optional
        hint="Shown as recorded by the Tatva team, not independently verified, and never as a customer quote."
        defaultValue={testimonial ?? ""}
        className="min-h-16"
        maxLength={1000}
        wrapClassName={adminSpan}
      />
      <EvidenceField label="Evidence note (required when the client note or QC notes change)" />
      <Button type="submit" disabled={pending} className={`${adminSubmit} ${adminSpan}`}>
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
      className={adminFormGrid}
      onSubmit={(event) => {
        event.preventDefault();
        const target = event.currentTarget;
        const form = new FormData(target);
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
            if (product) {
              toast.success("Product updated");
            } else {
              // The new product appears in the list above. The blank form is cleared, photo and video
              // included, so pressing "Add product" again cannot try to add the same product twice.
              toast.success("Product added");
              target.reset();
            }
            router.refresh();
          }
        });
      }}
    >
      <AdminInput name="name" label="Product name" defaultValue={product?.name ?? ""} />
      <AdminInput name="slug" label="Slug" hint="Lowercase letters, numbers and hyphens." defaultValue={product?.slug ?? ""} />
      <AdminInput
        name="applicationFamily"
        label="Application family"
        optional
        hint="Saved as General when empty."
        defaultValue={product?.application_family ?? ""}
      />
      <AdminInput name="category" label="Category" optional defaultValue={product?.category ?? ""} />
      <div className={adminSpan}>
        <AdminMediaField name="photoUrl" label="Product photo" defaultValue={product?.photo_url} placeholder="https://… product photo" />
      </div>
      <div className={adminSpan}>
        <AdminMediaField name="youtubeUrl" label="Product video or link" kind="video" defaultValue={product?.youtube_url} />
      </div>
      <AdminInput name="priceLabel" label="Indicative price" optional defaultValue={product?.indicative_price_label ?? ""} wrapClassName={adminSpan} />
      <AdminTextarea name="description" label="Description" optional defaultValue={product?.description ?? ""} className="min-h-16" wrapClassName={adminSpan} />
      <Button type="submit" disabled={pending} className={`${adminSubmit} ${adminSpan}`}>
        {product ? "Update product" : "Add product"}
      </Button>
      <AdminFormError error={error} />
    </form>
  );
}

/**
 * Operator note for a brand page. Shown publicly as "A note from the Tatva
 * team", typed in by the team, not AI-generated and not a customer review, with
 * no source count. The console cannot write an AI summary.
 */
export function AdminOperatorNoteForm({ organisationId, summary }: { organisationId: string; summary?: string | null }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <form
      className={adminFormGrid}
      onSubmit={(event) => {
        event.preventDefault();
        const form = new FormData(event.currentTarget);
        runForm(
          start,
          setError,
          router,
          () => adminSaveOperatorNote(organisationId, String(form.get("summary") ?? ""), String(form.get("evidenceNote") ?? "")),
          { successToast: "Operator note saved" },
        );
      }}
    >
      <AdminTextarea
        name="summary"
        label="Operator note"
        hint="What the Tatva team wants buyers to know, in at least 20 characters. Do not paraphrase reviews as if a model summarised them."
        defaultValue={summary ?? ""}
        maxLength={1200}
        className="min-h-24"
        wrapClassName={adminSpan}
      />
      <EvidenceField />
      <Button type="submit" disabled={pending} className={`${adminSubmit} ${adminSpan}`}>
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
      className={adminFormGrid}
      onSubmit={(event) => {
        event.preventDefault();
        const target = event.currentTarget;
        const form = new FormData(target);
        runForm(
          start,
          setError,
          router,
          () =>
            adminLinkProductProject({
              productId: String(form.get("productId") ?? ""),
              projectId: String(form.get("projectId") ?? ""),
              application: String(form.get("application") ?? ""),
              location: String(form.get("location") ?? ""),
              useConfirmed: form.get("useConfirmed") === "on",
              evidenceNote: String(form.get("evidenceNote") ?? ""),
            }),
          { successToast: "Product linked to the project", resetForm: target },
        );
      }}
    >
      <AdminSelect name="productId" label="Product">
        {products.map((product) => (
          <option key={product.id} value={product.id}>
            {product.name}
          </option>
        ))}
      </AdminSelect>
      <AdminSelect name="projectId" label="Project">
        {projects.map((project) => (
          <option key={project.id} value={project.id}>
            {project.name}
          </option>
        ))}
      </AdminSelect>
      <AdminInput name="application" label="Application" optional />
      <AdminInput name="location" label="Location on project" optional />
      <label className={`${adminCheckRow} ${adminSpan}`}>
        <input type="checkbox" name="useConfirmed" className="size-4 shrink-0" />
        Use confirmed by the Tatva team (shows as verified)
      </label>
      <EvidenceField />
      <Button type="submit" disabled={pending} className={`${adminSubmit} ${adminSpan}`}>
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
  options?: {
    /** Shown after a successful save, so the operator knows it went through. */
    successToast?: string;
    /**
     * "Add" forms only: cleared after success, so pressing the button again cannot add the same
     * row twice. Never an edit form: reset() puts a <select> back on its first-loaded option.
     */
    resetForm?: HTMLFormElement;
  },
) {
  start(async () => {
    const result = await action();
    if (!result.ok) setError(result.error);
    else {
      setError(null);
      if (options?.successToast) toast.success(options.successToast);
      options?.resetForm?.reset();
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
      className="flex flex-wrap items-end gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        const kind = String(new FormData(event.currentTarget).get("kind"));
        runForm(
          start,
          setError,
          router,
          () => adminSetPassportKind(organisationId, kind === "product_brand" || kind === "other" ? kind : "service_brand"),
          { successToast: "Public kind saved" },
        );
      }}
    >
      <AdminSelect name="kind" defaultValue={current ?? "other"} label="Public kind" wrapClassName="w-full sm:w-56">
        <option value="service_brand">Service brand</option>
        <option value="product_brand">Product brand</option>
        <option value="other">Other company</option>
      </AdminSelect>
      <Button type="submit" disabled={pending} className="h-11 w-full sm:h-9 sm:w-auto">
        Save kind
      </Button>
      <AdminFormError error={error} />
    </form>
  );
}

export function AdminPerformanceForm({
  organisationId,
  onTimePct,
  completedProjects,
  ongoingProjects,
}: {
  organisationId: string;
  onTimePct?: number | null;
  completedProjects?: number | null;
  ongoingProjects?: number | null;
}) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <form
      className={adminFormGrid}
      onSubmit={(event) => {
        event.preventDefault();
        const form = new FormData(event.currentTarget);
        runForm(
          start,
          setError,
          router,
          () =>
            adminSavePerformance(organisationId, {
              onTimePct: String(form.get("onTimePct") ?? ""),
              completedProjects: String(form.get("completedProjects") ?? ""),
              ongoingProjects: String(form.get("ongoingProjects") ?? ""),
              evidenceNote: String(form.get("evidenceNote") ?? ""),
            }),
          { successToast: "Performance saved" },
        );
      }}
    >
      <AdminInput name="onTimePct" type="number" min={0} max={100} step="0.1" label="On-time delivery (%)" optional defaultValue={onTimePct ?? ""} />
      <AdminInput name="completedProjects" type="number" min={0} step={1} label="Completed projects" optional defaultValue={completedProjects ?? ""} />
      <AdminInput name="ongoingProjects" type="number" min={0} step={1} label="Ongoing projects" optional defaultValue={ongoingProjects ?? ""} />
      <EvidenceField hint={`Where the figures come from (for example handover certificates seen). Public pages label them "Recorded by the Tatva team, not independently verified". ${EVIDENCE_HINT}`} />
      <Button type="submit" disabled={pending} className={`${adminSubmit} ${adminSpan}`}>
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
      className={adminFormGrid}
      onSubmit={(event) => {
        event.preventDefault();
        const target = event.currentTarget;
        const form = new FormData(target);
        runForm(
          start,
          setError,
          router,
          () =>
            adminSaveStrength(
              organisationId,
              String(form.get("title") ?? ""),
              String(form.get("metric") ?? ""),
              String(form.get("body") ?? ""),
              String(form.get("evidenceNote") ?? ""),
            ),
          { successToast: "Strength added", resetForm: target },
        );
      }}
    >
      <AdminInput name="title" label="Strength title" />
      <AdminInput name="metric" label="Metric label" optional />
      <AdminTextarea name="body" label="Why this is public evidence" optional className="min-h-16" maxLength={600} wrapClassName={adminSpan} />
      <EvidenceField />
      <Button type="submit" disabled={pending} className={`${adminSubmit} ${adminSpan}`}>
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
      className={adminFormGrid}
      onSubmit={(event) => {
        event.preventDefault();
        const target = event.currentTarget;
        const form = new FormData(target);
        runForm(
          start,
          setError,
          router,
          () => adminSaveVideo(organisationId, String(form.get("title") ?? ""), String(form.get("youtubeUrl") ?? ""), String(form.get("duration") ?? "")),
          { successToast: "Video added", resetForm: target },
        );
      }}
    >
      <AdminInput name="title" label="Video title" />
      <AdminInput name="duration" label="Duration" optional placeholder="3 min" />
      <div className={adminSpan}>
        <AdminMediaField name="youtubeUrl" label="Walkthrough video" kind="video" />
      </div>
      <Button type="submit" disabled={pending} className={`${adminSubmit} ${adminSpan}`}>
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
      className={adminFormGrid}
      onSubmit={(event) => {
        event.preventDefault();
        const target = event.currentTarget;
        const form = new FormData(target);
        runForm(
          start,
          setError,
          router,
          () =>
            adminSavePortfolioItem(profileId, {
              imageUrl: String(form.get("imageUrl") ?? ""),
              caption: String(form.get("caption") ?? ""),
              workCategory: String(form.get("workCategory") ?? ""),
              location: String(form.get("location") ?? ""),
              projectId: String(form.get("projectId") ?? ""),
            }),
          { successToast: "Work photo added", resetForm: target },
        );
      }}
    >
      <div className={adminSpan}>
        <AdminMediaField name="imageUrl" label="Work photo" placeholder="https://… work photo" />
      </div>
      <AdminInput name="caption" label="Caption" optional wrapClassName={adminSpan} />
      <AdminInput name="workCategory" label="Category" optional />
      <AdminInput name="location" label="Location" optional />
      <AdminSelect name="projectId" label="Linked project" wrapClassName={adminSpan}>
        <option value="">No linked project</option>
        {projects.map((project) => (
          <option key={project.id} value={project.id}>
            {project.name}
          </option>
        ))}
      </AdminSelect>
      <Button type="submit" disabled={pending} className={`${adminSubmit} ${adminSpan}`}>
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
      className={adminFormGrid}
      onSubmit={(event) => {
        event.preventDefault();
        const target = event.currentTarget;
        const form = new FormData(target);
        runForm(
          start,
          setError,
          router,
          () =>
            adminSaveSupervisorReview(profileId, {
              reviewerName: String(form.get("reviewerName") ?? ""),
              designation: String(form.get("designation") ?? ""),
              companyName: String(form.get("companyName") ?? ""),
              body: String(form.get("body") ?? ""),
              relationshipConfirmed: form.get("relationshipConfirmed") === "on",
              evidenceNote: String(form.get("evidenceNote") ?? ""),
            }),
          { successToast: "Supervisor review added", resetForm: target },
        );
      }}
    >
      <AdminInput name="reviewerName" label="Reviewer name" />
      <AdminInput name="designation" label="Designation" optional />
      <AdminInput name="companyName" label="Company" optional />
      <AdminTextarea
        name="body"
        label="What the supervisor said"
        hint="Their words as you heard them. Shown as recorded by the Tatva team, never as a direct quote."
        className="min-h-16"
        maxLength={1000}
        wrapClassName={adminSpan}
      />
      <label className={`${adminCheckRow} ${adminSpan}`}>
        <input type="checkbox" name="relationshipConfirmed" className="size-4 shrink-0" />
        Working relationship confirmed by the Tatva team (shows as verified relationship)
      </label>
      <EvidenceField hint={`How you heard this from the supervisor and how the relationship was confirmed. ${EVIDENCE_HINT}`} />
      <Button type="submit" disabled={pending} className={`${adminSubmit} ${adminSpan}`}>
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
      className={adminFormGrid}
      onSubmit={(event) => {
        event.preventDefault();
        const target = event.currentTarget;
        const form = new FormData(target);
        runForm(
          start,
          setError,
          router,
          () =>
            adminSaveSkillFact(profileId, {
              skillName: String(form.get("skillName") ?? ""),
              years: String(form.get("years") ?? ""),
              verifiedProjects: String(form.get("verifiedProjects") ?? ""),
              tools: String(form.get("tools") ?? ""),
              evidenceNote: String(form.get("evidenceNote") ?? ""),
            }),
          { successToast: "Skill fact added", resetForm: target },
        );
      }}
    >
      <AdminInput name="skillName" label="Skill name" wrapClassName={adminSpan} />
      <AdminInput name="years" type="number" min={0} max={80} step="0.5" label="Years" optional />
      <AdminInput name="verifiedProjects" type="number" min={0} step={1} label="Verified projects" optional />
      <AdminInput name="tools" label="Tools" optional hint="Separate with commas." wrapClassName={adminSpan} />
      <EvidenceField hint={`Which projects were checked and how. ${EVIDENCE_HINT}`} />
      <Button type="submit" disabled={pending} className={`${adminSubmit} ${adminSpan}`}>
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
      className={adminFormGrid}
      onSubmit={(event) => {
        event.preventDefault();
        const target = event.currentTarget;
        const form = new FormData(target);
        runForm(
          start,
          setError,
          router,
          () => adminAddProjectContributor(String(form.get("projectId") ?? ""), String(form.get("profileId") ?? ""), String(form.get("role") ?? "")),
          { successToast: "Request sent. They appear on the project once they accept.", resetForm: target },
        );
      }}
    >
      <AdminSelect name="projectId" label="Project">
        {projects.map((project) => (
          <option key={project.id} value={project.id}>
            {project.name}
          </option>
        ))}
      </AdminSelect>
      <AdminSelect name="profileId" label="Person">
        {people.map((person) => (
          <option key={person.id} value={person.id}>
            {person.full_name}
          </option>
        ))}
      </AdminSelect>
      <AdminInput
        name="role"
        label="Role on this project"
        optional
        hint="The person is notified and stays off the project and brand pages until they accept."
        maxLength={80}
        wrapClassName={adminSpan}
      />
      <Button type="submit" disabled={pending} className={`${adminSubmit} ${adminSpan}`}>
        Name on project
      </Button>
      <AdminFormError error={error} />
    </form>
  );
}
