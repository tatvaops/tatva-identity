import { createResilientFetch } from "@/lib/supabase/resilient-fetch";

/**
 * Options shared by every Supabase client in the app: no automatic retries
 * (they turned an outage into 7 s per query) and a fetch that times out and
 * fails fast while Supabase is unreachable. See resilient-fetch.ts.
 */
export function resilientClientOptions(timeoutMs?: number) {
  return {
    db: { retry: false },
    global: { fetch: createResilientFetch({ timeoutMs }) },
  } as const;
}
