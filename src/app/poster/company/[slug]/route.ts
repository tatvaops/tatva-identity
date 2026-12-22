import { loadCompanyPoster } from "@/lib/poster/poster-data";
import { posterResponse } from "@/lib/poster/poster-response";

/**
 * "Now hiring at" share poster listing up to five open roles. No open roles answers 404.
 * Canonical address: /poster/company/<slug>.png, with ?format=square and ?download=1; other spellings redirect to it.
 */
export async function GET(request: Request, context: { params: Promise<{ slug: string }> }) {
  const { slug } = await context.params;
  return posterResponse(request, "company", slug, loadCompanyPoster);
}
