"use client";

import { useEffect } from "react";
import { recordProjectView } from "@/lib/actions/growth";

export function RecordProjectView({ projectId }: { projectId: string }) {
  useEffect(() => {
    recordProjectView(projectId).catch(() => undefined);
  }, [projectId]);
  return null;
}
