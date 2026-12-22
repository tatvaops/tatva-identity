import { createResilientFetch } from "@/lib/supabase/resilient-fetch";

/**
 * Options shared by every Supabase client in the app: none of supabase-js's own
 * retries (they turned an outage into 7 s per query), and a fetch that times out,
 * sends a read once more when its connection was dropped, and fails fast while
 * Supabase is unreachable. See resilient-fetch.ts.
 */
export function resilientClientOptions(timeoutMs?: number) {
  return {
    db: { retry: false },
    global: { fetch: createResilientFetch({ timeoutMs }) },
  } as const;
}
