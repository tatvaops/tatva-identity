import { loadGigPoster } from "@/lib/poster/poster-data";
import { posterResponse } from "@/lib/poster/poster-response";

/**
 * "We're hiring" share poster for an open gig. Closed, filled or hidden gigs answer 404.
 * Canonical address: /poster/gig/<id>.png, with ?format=square and ?download=1; other spellings redirect to it.
 */
export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  return posterResponse(request, "gig", id, loadGigPoster);
}
