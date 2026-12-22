/**
 * fetch for Supabase clients that fails fast when Supabase is unreachable, without
 * mistaking one dropped connection or one slow query for an outage.
 *
 * Without it, a database outage (paused project, DNS failure, network partition) made every
 * page hang: supabase-js retried failed reads three times with 1 s + 2 s + 4 s backoff, so
 * one query wave cost 7 s and a typical page 14 s before showing an error.
 *
 * - Each request has a hard timeout.
 * - A read whose connection was dropped is sent once more, straight away, on a new
 *   connection. The usual cause is a kept-alive connection the other side had already closed
 *   (a server waking from idle finds several at once), which says nothing about whether
 *   Supabase is up. Writes are never repeated.
 * - After FAILURES_TO_OPEN network-level failures in a row (DNS, connection refused or reset,
 *   timeout) with no answer in between, a short-lived circuit breaker makes further Supabase
 *   calls fail immediately instead of each waiting again. After the cool-down calls go
 *   through again: one more failure opens it again, any answer closes it.
 *   HTTP error responses (4xx / 5xx) are answers, not outages, and never trip it.
 * - State is per server instance only; nothing is shared between users.
 */

const DEFAULT_TIMEOUT_MS = 8000;
const COOL_DOWN_MS = 10_000;
const FAILURES_TO_OPEN = 3;

type BreakerState = { failures: number; openUntil: number };
const state: BreakerState = { failures: 0, openUntil: 0 };

export class SupabaseUnavailableError extends Error {
  constructor(message = "Supabase is unreachable") {
    super(message);
    this.name = "SupabaseUnavailableError";
  }
}

function errorCode(error: unknown): string {
  const err = error as { code?: string; cause?: { code?: string } } | null;
  return err?.code ?? err?.cause?.code ?? "";
}

/** Errors that mean "could not reach the server", as opposed to an HTTP error response. */
export function isNetworkFailure(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const err = error as { name?: string; message?: string };
  if (err.name === "AbortError" || err.name === "TimeoutError" || err.name === "SupabaseUnavailableError") return true;
  if (
    /^(ENOTFOUND|EAI_AGAIN|ECONNREFUSED|ECONNRESET|EPIPE|ETIMEDOUT|EHOSTUNREACH|ENETUNREACH|UND_ERR_CONNECT_TIMEOUT|UND_ERR_SOCKET)$/.test(
      errorCode(error),
    )
  ) {
    return true;
  }
  return err.name === "TypeError" && /fetch failed/i.test(String(err.message ?? ""));
}

/** The connection existed and was closed under the request, so a new one may well work. */
function isDroppedConnection(error: unknown): boolean {
  return /^(ECONNRESET|EPIPE|UND_ERR_SOCKET)$/.test(errorCode(error));
}

/** GET and HEAD change nothing, so sending one twice is safe. */
function isRead(input: Parameters<typeof fetch>[0], init?: RequestInit): boolean {
  const method = init?.method ?? (input instanceof Request ? input.method : "GET");
  return /^(GET|HEAD)$/i.test(method);
}

export function breakerOpen(now: number = Date.now()): boolean {
  return now < state.openUntil;
}

/** Counts one network-level failure and opens the breaker once enough came in a row. */
export function recordNetworkFailure(now: number = Date.now()) {
  state.failures += 1;
  if (state.failures >= FAILURES_TO_OPEN) state.openUntil = now + COOL_DOWN_MS;
}

/** Supabase answered: earlier failures no longer say anything about it. */
export function resetBreaker() {
  state.failures = 0;
  state.openUntil = 0;
}

export function createResilientFetch(options: { timeoutMs?: number; baseFetch?: typeof fetch } = {}): typeof fetch {
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  return async (input, init) => {
    const baseFetch = options.baseFetch ?? globalThis.fetch;
    const send = async () => {
      if (breakerOpen()) throw new SupabaseUnavailableError();
      const timeout = AbortSignal.timeout(timeoutMs);
      const signal = init?.signal ? AbortSignal.any([init.signal, timeout]) : timeout;
      const response = await baseFetch(input, { ...init, signal });
      resetBreaker();
      return response;
    };
    try {
      return await send().catch((error: unknown) => {
        if (init?.signal?.aborted || !isRead(input, init) || !isDroppedConnection(error)) throw error;
        return send();
      });
    } catch (error) {
      // A caller's own abort is not an outage, and a call refused by the open breaker is not a new failure.
      if (!init?.signal?.aborted && !(error instanceof SupabaseUnavailableError) && isNetworkFailure(error)) {
        recordNetworkFailure();
      }
      throw error;
    }
  };
}
