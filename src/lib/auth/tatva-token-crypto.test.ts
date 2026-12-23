import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { decryptTatvaSecret, encryptTatvaSecret } from "./tatva-token-crypto";

describe("tatva token crypto", () => {
  it("round-trips a token and rejects a tampered payload", () => {
    const env = { NODE_ENV: "test", TATVA_TOKEN_ENCRYPTION_KEY: "a".repeat(64) };
    const sealed = encryptTatvaSecret("access-token-value", env);
    assert.ok(sealed);
    assert.equal(decryptTatvaSecret(sealed, env), "access-token-value");
    const parts = sealed.split(".");
    // Flip one bit of the 16-byte tag, so the tampered tag never equals the real one.
    const tag = Buffer.from(parts[2] ?? "", "base64url");
    assert.equal(tag.length, 16);
    tag[0] ^= 0x01;
    parts[2] = tag.toString("base64url");
    assert.equal(decryptTatvaSecret(parts.join("."), env), null);
  });

  it("refuses to encrypt in production without a key", () => {
    assert.equal(encryptTatvaSecret("token", { NODE_ENV: "production" }), null);
  });
});
