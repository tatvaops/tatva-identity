"use client";

import { useEffect } from "react";
import { recordOrganisationView } from "@/lib/actions/growth";

export function RecordOrgView({ organisationId }: { organisationId: string }) {
  useEffect(() => {
    recordOrganisationView(organisationId).catch(() => undefined);
  }, [organisationId]);
  return null;
}
