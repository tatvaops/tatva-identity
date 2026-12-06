/**
 * fetch for Supabase clients that fails fast when Supabase is unreachable.
 *
 * Without this, a database outage (paused project, DNS failure, network
 * partition) made every page hang: supabase-js retries failed reads three times
 * with 1 s + 2 s + 4 s backoff, so one query wave cost 7 s and a typical page
 * 14 s before showing an error.
 *
 * - Each request has a hard timeout.
 * - After a network-level failure (DNS, connection refused or reset, timeout),
 *   a short-lived circuit breaker makes further Supabase calls fail immediately
 *   instead of each waiting again. It closes by itself after the cool-down.
 *   HTTP error responses (4xx / 5xx) are answers, not outages, and never trip it.
 * - State is per server instance only; nothing is shared between users.
 */

const DEFAULT_TIMEOUT_MS = 8000;
const COOL_DOWN_MS = 30_000;

type BreakerState = { openUntil: number };
const state: BreakerState = { openUntil: 0 };

export class SupabaseUnavailableError extends Error {
  constructor(message = "Supabase is unreachable") {
    super(message);
    this.name = "SupabaseUnavailableError";
  }
}

/** Errors that mean "could not reach the server", as opposed to an HTTP error response. */
export function isNetworkFailure(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const err = error as { name?: string; code?: string; cause?: { code?: string; name?: string } };
  if (err.name === "AbortError" || err.name === "TimeoutError" || err.name === "SupabaseUnavailableError") return true;
  const code = err.code ?? err.cause?.code ?? "";
  if (/^(ENOTFOUND|EAI_AGAIN|ECONNREFUSED|ECONNRESET|ETIMEDOUT|EHOSTUNREACH|ENETUNREACH|UND_ERR_CONNECT_TIMEOUT|UND_ERR_SOCKET)$/.test(code)) {
    return true;
  }
  return err.name === "TypeError" && /fetch failed/i.test(String((error as Error).message ?? ""));
}

export function breakerOpen(now: number = Date.now()): boolean {
  return now < state.openUntil;
}

export function tripBreaker(now: number = Date.now()) {
  state.openUntil = now + COOL_DOWN_MS;
}

export function resetBreaker() {
  state.openUntil = 0;
}

export function createResilientFetch(options: { timeoutMs?: number; baseFetch?: typeof fetch } = {}): typeof fetch {
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  return async (input, init) => {
    const baseFetch = options.baseFetch ?? globalThis.fetch;
    if (breakerOpen()) throw new SupabaseUnavailableError();
    const timeout = AbortSignal.timeout(timeoutMs);
    const signal = init?.signal ? AbortSignal.any([init.signal, timeout]) : timeout;
    try {
      return await baseFetch(input, { ...init, signal });
    } catch (error) {
      // A caller's own abort is not an outage.
      if (!init?.signal?.aborted && isNetworkFailure(error)) tripBreaker();
      throw error;
    }
  };
}
