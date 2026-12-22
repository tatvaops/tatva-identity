import { Badge } from "@/components/ui/badge";
import {
  CREDENTIAL_STATE_LABEL,
  credentialCategoryLabel,
  isCredentialInactive,
  publicCredentialState,
} from "@/lib/domain/credentials";
import { cn } from "@/lib/utils";
import { formatDateKey } from "@/lib/verify-gate/credential-status";
import type { ProfileCertification } from "@/lib/types/identity";

export function CredentialCard({ credential }: { credential: ProfileCertification }) {
  const inactive = isCredentialInactive(credential);
  const state = publicCredentialState(credential);
  return (
    <div
      className={cn(
        "flex min-w-0 items-start gap-3 py-0.5",
        state === "revoked" && "rounded-md bg-destructive/5 px-2",
        state === "expired" && "rounded-md bg-amber-50/50 px-2",
      )}
    >
      <div className="min-w-0 flex-1">
        <p className="type-micro">{credentialCategoryLabel(credential.category)}</p>
        <p className="type-card mt-0.5 break-words">{credential.name}</p>
        {credential.issuer ? <p className="mt-0.5 text-sm text-muted-foreground">{credential.issuer}</p> : null}
        <p className="type-meta mt-0.5 text-muted-foreground">
          {[
            credential.issueDate ? `Issued ${formatDateKey(credential.issueDate)}` : null,
            credential.expiryDate ? `Expires ${formatDateKey(credential.expiryDate)}` : null,
            credential.credentialIdPublic,
          ]
            .filter(Boolean)
            .join(" · ")}
        </p>
      </div>
      <Badge
        variant={state === "verified" ? "verify" : state === "revoked" ? "warning" : inactive ? "warning" : "outline"}
        className="shrink-0 capitalize"
      >
        {CREDENTIAL_STATE_LABEL[state]}
      </Badge>
    </div>
  );
}
