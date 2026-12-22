import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createRenderGate } from "@/lib/poster/poster-gate";

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

const tick = () => new Promise((resolve) => setImmediate(resolve));

describe("render gate", () => {
  it("runs at most the limit at once, queues the next and refuses the rest", async () => {
    const gate = createRenderGate(2, 1);
    const a = deferred<string>();
    const b = deferred<string>();
    const order: string[] = [];
    const first = gate.run(() => a.promise);
    const second = gate.run(() => b.promise);
    const third = gate.run(async () => {
      order.push("third started");
      return "c";
    });
    await tick();
    assert.equal(gate.active, 2);
    assert.equal(gate.waiting, 1);
    assert.deepEqual(order, []);
    // The queue is full: refused at once, nothing run.
    assert.deepEqual(await gate.run(async () => "d"), { ok: false });

    a.resolve("a");
    assert.deepEqual(await first, { ok: true, value: "a" });
    assert.deepEqual(await third, { ok: true, value: "c" });
    assert.deepEqual(order, ["third started"]);
    b.resolve("b");
    assert.deepEqual(await second, { ok: true, value: "b" });
    await tick();
    assert.equal(gate.active, 0);
    assert.equal(gate.waiting, 0);
  });

  it("frees its slot when a task fails", async () => {
    const gate = createRenderGate(1, 0);
    await assert.rejects(gate.run(async () => {
      throw new Error("boom");
    }));
    assert.equal(gate.active, 0);
    assert.deepEqual(await gate.run(async () => 1), { ok: true, value: 1 });
  });
});
