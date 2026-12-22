import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { isMissingColumnError } from "@/lib/embed/load-errors";

describe("isMissingColumnError", () => {
  it("accepts missing-column and not-granted errors", () => {
    assert.equal(isMissingColumnError({ code: "42703", message: "column organisations.gst_verified does not exist" }), true);
    assert.equal(isMissingColumnError({ code: "42501", message: "permission denied for table organisations" }), true);
    assert.equal(isMissingColumnError({ code: "PGRST204", message: "Could not find the 'passport_kind' column" }), true);
  });

  it("rejects transient and unknown failures, so they answer 503", () => {
    assert.equal(isMissingColumnError({ code: "57014", message: "canceling statement due to statement timeout" }), false);
    assert.equal(isMissingColumnError({ code: "PGRST301", message: "JWT expired" }), false);
    assert.equal(isMissingColumnError({ code: "", message: "TypeError: fetch failed" }), false);
    // The code decides, never the wording: a timeout that mentions a column is still a timeout.
    assert.equal(isMissingColumnError({ message: "timeout reading column gst_verified" }), false);
    assert.equal(isMissingColumnError({ code: null }), false);
    assert.equal(isMissingColumnError(null), false);
    assert.equal(isMissingColumnError(undefined), false);
  });
});
