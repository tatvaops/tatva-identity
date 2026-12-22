/**
 * Checklist for the site gate check, built only from public states already on
 * the passport: the identity flag, the employment flag, and each public
 * credential. Nothing here is a score, and nothing is inferred.
 */
import {
  credentialValidity,
  credentialValidityDetail,
  credentialValidityLabel,
  formatDateKey,
  type CredentialValidity,
} from "@/lib/verify-gate/credential-status";

/** ok: verified. warn: verified but expiring. fail: expired or revoked. neutral: not verified. */
export type GateTone = "ok" | "warn" | "fail" | "neutral";

export type GateCheck = {
  id: string;
  kind: "identity" | "employment" | "credential";
  label: string;
  /** Short state shown in bold beside the icon. */
  status: string;
  detail: string | null;
  tone: GateTone;
  /** Counts toward "N of M checks verified". */
  verified: boolean;
};

export type GateCredentialInput = {
  id: string;
  name: string;
  issuer: string | null;
  expiryDate: string | null;
  verificationState: string;
};

export type GateSummary = {
  verified: number;
  total: number;
  headline: string;
  tone: "all" | "some" | "none";
};

export type GateEmployer = {
  name: string;
  role: string | null;
  /**
   * Where the employer line comes from, so the card never claims more:
   * role_verified: a current role listed as organisation-verified.
   * role_self_declared: a current role the person added themselves.
   * profile: no current role; only the passport's current-organisation field,
   * whose provenance is not recorded (so no role and no provenance is shown).
   */
  basis: "role_verified" | "role_self_declared" | "profile";
};

export type GateExperienceInput = {
  title: string;
  organisationId: string | null;
  organisationNameText: string | null;
  isCurrent: boolean;
  source: string;
};

/** Caption under the employer name. States only what the passport records. */
export function employerBasisLabel(basis: GateEmployer["basis"]): string {
  switch (basis) {
    case "role_verified":
      return "Role listed as organisation verified";
    case "role_self_declared":
      return "Role listed as self declared";
    case "profile":
      return "Listed on the passport as current organisation";
  }
}

function join(...partsList: (string | null | undefined)[]): string | null {
  const text = partsList.filter(Boolean).join(" · ");
  return text || null;
}

export function credentialCheck(credential: GateCredentialInput, now: Date): GateCheck {
  const validity: CredentialValidity = credentialValidity(credential.expiryDate, now);
  const base = {
    id: `credential-${credential.id}`,
    kind: "credential" as const,
    label: credential.name.trim() || "Credential",
  };
  const issuer = credential.issuer?.trim() ? `Issued by ${credential.issuer.trim()}` : null;
  const dates = credentialValidityDetail(validity);

  if (credential.verificationState === "revoked") {
    return { ...base, status: "Revoked", detail: join(issuer), tone: "fail", verified: false };
  }
  if (validity.kind === "expired") {
    return { ...base, status: "Expired", detail: join(dates, issuer), tone: "fail", verified: false };
  }
  if (credential.verificationState === "expired") {
    // Marked expired on the passport even though no past date is recorded.
    return { ...base, status: "Expired", detail: join("Marked expired on the passport", issuer), tone: "fail", verified: false };
  }
  const dateStatus = credentialValidityLabel(validity);
  if (credential.verificationState === "verified") {
    return {
      ...base,
      status: dateStatus,
      detail: join("Verified on IDENTITI", dates, issuer),
      tone: validity.kind === "expiring" ? "warn" : "ok",
      verified: true,
    };
  }
  const unverified =
    credential.verificationState === "pending" ? "Verification pending" : "Self declared, not verified";
  // Nobody checked this date, so it is quoted as the passport states it and never as "Valid until".
  const statedExpiry =
    validity.kind === "valid" || validity.kind === "expiring"
      ? `Expiry date ${formatDateKey(validity.expiresOn)} (self declared)`
      : null;
  return {
    ...base,
    status: unverified,
    detail: join(validity.kind === "valid" ? null : dateStatus, statedExpiry, issuer),
    tone: "neutral",
    verified: false,
  };
}

export function buildGateChecklist(input: {
  identityVerified: boolean;
  employmentVerified: boolean;
  credentials: readonly GateCredentialInput[];
  now: Date;
}): GateCheck[] {
  const identity: GateCheck = input.identityVerified
    ? {
        id: "identity",
        kind: "identity",
        label: "Identity",
        status: "Verified",
        detail: "Identity check completed on IDENTITI. Document numbers are not shown.",
        tone: "ok",
        verified: true,
      }
    : {
        id: "identity",
        kind: "identity",
        label: "Identity",
        status: "Not verified",
        detail: "No completed identity check on this passport.",
        tone: "neutral",
        verified: false,
      };
  // The flag is set when an IDENTITI operator approves an employment
  // verification request. It records neither which employer nor whether the
  // employment is current, so the wording must not say either.
  const employment: GateCheck = input.employmentVerified
    ? {
        id: "employment",
        kind: "employment",
        label: "Employment",
        status: "Employment verified",
        detail:
          "The passport carries the employment-verified mark. It does not name an employer or confirm current employment.",
        tone: "ok",
        verified: true,
      }
    : {
        id: "employment",
        kind: "employment",
        label: "Employment",
        status: "Not verified",
        detail: "The passport does not carry the employment-verified mark.",
        tone: "neutral",
        verified: false,
      };
  return [identity, employment, ...input.credentials.map((credential) => credentialCheck(credential, input.now))];
}

/** A count of the checks above, stated as a fact. Never a score or a decision. */
export function summariseGateChecks(checks: readonly GateCheck[]): GateSummary {
  const total = checks.length;
  const verified = checks.filter((check) => check.verified).length;
  const noun = total === 1 ? "check" : "checks";
  return {
    verified,
    total,
    headline: `${verified} of ${total} ${noun} verified`,
    tone: total > 0 && verified === total ? "all" : verified === 0 ? "none" : "some",
  };
}

/**
 * The current employer as listed on the passport, or null. Callers pass
 * experiences only when the person shows experience publicly.
 */
export function pickCurrentEmployer(
  experiences: readonly GateExperienceInput[],
  currentOrganisation: { id: string; name: string } | null,
): GateEmployer | null {
  const current = experiences.filter((item) => item.isCurrent);
  const nameOf = (item: (typeof current)[number]) =>
    (currentOrganisation && item.organisationId === currentOrganisation.id ? currentOrganisation.name : null) ??
    item.organisationNameText?.trim() ??
    "";
  const named = current.filter((item) => nameOf(item));
  const chosen = named.find((item) => item.source === "organisation_verified") ?? named[0];
  if (chosen) {
    return {
      name: nameOf(chosen),
      role: chosen.title.trim() || null,
      basis: chosen.source === "organisation_verified" ? "role_verified" : "role_self_declared",
    };
  }
  // Only the profile's current-organisation field: no role exists to describe.
  if (currentOrganisation?.name.trim()) return { name: currentOrganisation.name.trim(), role: null, basis: "profile" };
  return null;
}
