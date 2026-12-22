"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { DirectoryList, DirectoryListItem } from "@/components/cards/directory-list";
import { OrgMonogram } from "@/components/identity/visuals";
import { respondToOrganisationInvite } from "@/lib/actions/organisation";
import { brandPublicHref } from "@/lib/domain/identiti-routes";
import type { Organisation } from "@/lib/types/identity";

export function OrganisationInvites({
  items,
}: {
  items: { id: string; roleTitle: string | null; organisation: Organisation }[];
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  if (items.length === 0) return null;
  return (
    <div className="space-y-3">
      <DirectoryList>
        {items.map((item) => (
          <DirectoryListItem key={item.id}>
            <div className="flex flex-col gap-2.5 px-3 py-3 sm:flex-row sm:items-center sm:justify-between sm:gap-3 sm:px-4 sm:py-3.5">
              <div className="flex min-w-0 items-start gap-2.5 sm:gap-3">
                <OrgMonogram
                  name={item.organisation.name}
                  size={36}
                  className="rounded-md"
                  src={item.organisation.logoPath}
                />
                <div className="min-w-0">
                  <p className="type-micro text-brand">Team invitation</p>
                  <p className="type-card mt-0.5 break-words text-foreground">{item.organisation.name}</p>
                  <p className="mt-0.5 text-sm text-text-secondary">{item.roleTitle || "Member invitation"}</p>
                  <a
                    className="mt-1 inline-flex min-h-11 items-center text-xs font-medium text-brand underline-offset-4 hover:underline focus-visible:underline focus-visible:outline-none sm:min-h-0"
                    href={brandPublicHref(item.organisation.passportKind, item.organisation.slug)}
                  >
                    View organisation
                  </a>
                </div>
              </div>
              <div className="grid shrink-0 grid-cols-2 gap-2 sm:flex">
                <Button
                  size="sm"
                  className="h-11 sm:h-9"
                  disabled={pending}
                  aria-label={`Accept the team invitation from ${item.organisation.name}`}
                  onClick={() =>
                    start(async () => {
                      const result = await respondToOrganisationInvite({ membershipId: item.id, accept: true });
                      if (!result.ok) setError(result.error);
                      else router.refresh();
                    })
                  }
                >
                  Accept
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  className="h-11 sm:h-9"
                  disabled={pending}
                  aria-label={`Decline the team invitation from ${item.organisation.name}`}
                  onClick={() =>
                    start(async () => {
                      const result = await respondToOrganisationInvite({ membershipId: item.id, accept: false });
                      if (!result.ok) setError(result.error);
                      else router.refresh();
                    })
                  }
                >
                  Decline
                </Button>
              </div>
            </div>
          </DirectoryListItem>
        ))}
      </DirectoryList>
      {error ? (
        <p className="text-sm text-destructive" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}
