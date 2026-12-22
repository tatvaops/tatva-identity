"use server";

/**
 * Feature: messaging-network-bulk-requests
 * One round trip for several incoming connection requests. Same rules as
 * acceptConnection / declineConnection (only the addressee can decide, only
 * while the request is pending), but a single update and a single revalidation.
 */
import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/actions/shared";
import { notify } from "@/lib/actions/notify";
import { isUuid } from "@/lib/domain/messaging-rules";
import { publicActionError } from "@/lib/public-error";

const MAX_BATCH = 100;

export type BulkConnectionResult = { ok: true; done: string[] } | { ok: false; error: string };

export async function decideConnections(
  connectionIds: string[],
  decision: "accept" | "decline",
): Promise<BulkConnectionResult> {
  if (decision !== "accept" && decision !== "decline") return { ok: false, error: "That action is not available." };
  const ids = Array.isArray(connectionIds) ? [...new Set(connectionIds.filter((id) => isUuid(id)))].slice(0, MAX_BATCH) : [];
  if (ids.length === 0) return { ok: false, error: "That item is no longer available." };
  const auth = await requireUser();
  if (auth.error || !auth.supabase || !auth.ctx.userId) return { ok: false, error: publicActionError(auth.error ?? "Unavailable") };

  const { data, error } = await auth.supabase
    .from("connections")
    .update({ status: decision === "accept" ? "accepted" : "declined" })
    .in("id", ids)
    .eq("addressee_id", auth.ctx.userId)
    .eq("status", "pending")
    .select("id, requester_id");
  if (error) return { ok: false, error: publicActionError(error.message) };

  const rows = (data ?? []) as { id: string; requester_id: string | null }[];
  if (rows.length > 0) {
    if (decision === "accept") {
      for (const row of rows) {
        await notify(auth.supabase, row.requester_id, "connection", "Connection accepted", undefined, "/network");
      }
      revalidatePath("/professionals");
      revalidatePath("/gig-workers");
    }
    revalidatePath("/network");
  }
  return { ok: true, done: rows.map((row) => row.id) };
}
