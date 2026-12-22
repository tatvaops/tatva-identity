import { loadJobPoster } from "@/lib/poster/poster-data";
import { posterResponse } from "@/lib/poster/poster-response";

/**
 * "We're hiring" share poster for an open job. Closed or hidden listings answer 404.
 * Canonical address: /poster/job/<id>.png, with ?format=square and ?download=1; other spellings redirect to it.
 */
export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  return posterResponse(request, "job", id, loadJobPoster);
}
