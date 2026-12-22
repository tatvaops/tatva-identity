import { loadPersonPoster } from "@/lib/poster/poster-data";
import { posterResponse } from "@/lib/poster/poster-response";

/**
 * Professional passport share poster with only true verification chips. Hidden or blocked people answer 404.
 * Canonical address: /poster/person/<handle>.png, with ?format=square and ?download=1; other spellings redirect to it.
 */
export async function GET(request: Request, context: { params: Promise<{ handle: string }> }) {
  const { handle } = await context.params;
  return posterResponse(request, "person", handle, loadPersonPoster);
}
