/**
 * A small in-process limit on work that is expensive to do at once (drawing a
 * poster reads the database, fetches images and encodes a large PNG). At most
 * `limit` tasks run together; up to `queue` more wait their turn; beyond that
 * the caller is refused at once so a burst cannot tie up the whole process.
 * It bounds one server instance, not the fleet: the CDN cache and the
 * canonical poster addresses do the rest.
 */
export type RenderGate = {
  /** Runs the task when a slot is free. Resolves to `{ ok: false }` when the queue is full. */
  run<T>(task: () => Promise<T>): Promise<{ ok: true; value: T } | { ok: false }>;
  readonly active: number;
  readonly waiting: number;
};

export function createRenderGate(limit: number, queue: number): RenderGate {
  const slots = Math.max(1, Math.floor(limit));
  const maxWaiting = Math.max(0, Math.floor(queue));
  let active = 0;
  const waiting: Array<() => void> = [];

  const release = () => {
    const next = waiting.shift();
    // The slot passes straight to the next waiter, so `active` does not change.
    if (next) next();
    else active -= 1;
  };

  return {
    async run<T>(task: () => Promise<T>) {
      if (active >= slots) {
        if (waiting.length >= maxWaiting) return { ok: false as const };
        await new Promise<void>((resolve) => waiting.push(resolve));
      } else {
        active += 1;
      }
      try {
        return { ok: true as const, value: await task() };
      } finally {
        release();
      }
    },
    get active() {
      return active;
    },
    get waiting() {
      return waiting.length;
    },
  };
}
