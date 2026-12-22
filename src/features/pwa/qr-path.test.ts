import assert from "node:assert/strict";
import { describe, it } from "node:test";
import QRCode from "qrcode";
import { QR_QUIET_ZONE, qrModel, qrPathData } from "@/features/pwa/qr-path";

/** Paint a path made of `M x y h w v1 h-w z` runs back into a set of dark cells. */
function paint(path: string): Set<string> {
  const cells = new Set<string>();
  for (const [, x, y, width] of path.matchAll(/M(\d+) (\d+)h(\d+)v1h-\d+z/g)) {
    for (let offset = 0; offset < Number(width); offset += 1) cells.add(`${Number(x) + offset},${y}`);
  }
  return cells;
}

describe("qrPathData", () => {
  it("merges each row's dark runs and offsets them by the quiet zone", () => {
    const grid = ["##.#", "....", ".###", "#..."];
    const path = qrPathData(4, (row, column) => grid[row]![column] === "#", 2);
    assert.equal(path, "M2 2h2v1h-2zM5 2h1v1h-1zM3 4h3v1h-3zM2 5h1v1h-1z");
  });

  it("is empty for a blank matrix", () => {
    assert.equal(qrPathData(3, () => false), "");
  });
});

describe("qrModel", () => {
  it("draws exactly the modules of the qrcode encoder, with a quiet zone", () => {
    const text = "https://identiti.example/verify/ravi-kumar";
    const model = qrModel(text);
    assert.ok(model);
    const { modules } = QRCode.create(text, { errorCorrectionLevel: "M" });
    assert.equal(model.size, modules.size + QR_QUIET_ZONE * 2);
    const painted = paint(model.path);
    let dark = 0;
    for (let row = 0; row < modules.size; row += 1) {
      for (let column = 0; column < modules.size; column += 1) {
        const on = modules.get(row, column) === 1;
        if (on) dark += 1;
        assert.equal(painted.has(`${column + QR_QUIET_ZONE},${row + QR_QUIET_ZONE}`), on, `module ${row},${column}`);
      }
    }
    assert.equal(painted.size, dark);
  });

  it("returns null for text the encoder cannot hold", () => {
    assert.equal(qrModel("x".repeat(5000)), null);
  });
});
