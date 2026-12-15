import { createServerSupabase } from "@/lib/supabase/server";
import { listFail, listOk, unconfiguredList, type ListResult } from "@/lib/data/query";

export type MemberReport = {
  id: string;
  entityKind: string;
  entityId: string;
  reason: string;
  status: string;
  createdAt: string;
  reviewedAt: string | null;
};

/** Reports the signed-in member filed. Row visibility is the database policy, not a client filter. */
export async function listMyReports(): Promise<ListResult<MemberReport>> {
  const supabase = await createServerSupabase();
  if (!supabase) return unconfiguredList();
  const { data, error } = await supabase
    .from("content_reports")
    .select("id, entity_kind, entity_id, reason, status, created_at, reviewed_at")
    .order("created_at", { ascending: false })
    .limit(40);
  if (error) return listFail(error.message);
  return listOk(
    (data ?? []).map((row) => ({
      id: String(row.id),
      entityKind: String(row.entity_kind),
      entityId: String(row.entity_id),
      reason: String(row.reason),
      status: String(row.status),
      createdAt: String(row.created_at),
      reviewedAt: row.reviewed_at ? String(row.reviewed_at) : null,
    })),
  );
}
