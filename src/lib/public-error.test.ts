import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { publicActionError, publicErrorMessage } from "./public-error";

const GENERIC = "Couldn't complete that action. Try again.";

describe("publicActionError", () => {
  it("falls back to the generic message when there is no error", () => {
    assert.equal(publicActionError(undefined), GENERIC);
    assert.equal(publicActionError(null), GENERIC);
    assert.equal(publicActionError(""), GENERIC);
  });

  it("keeps the existing deny-list", () => {
    for (const message of [
      "PGRST116: JSON object requested, multiple rows returned",
      'new row violates row-level security policy for table "profiles"',
      'duplicate key value violates unique constraint "profiles_handle_key"',
      "permission denied for table organisations",
      'column "foo" does not exist',
      "JWT expired",
      "TypeError: Failed to fetch",
    ]) {
      assert.equal(publicActionError(message), GENERIC, message);
    }
  });

  it("hides SQL and PostgREST vocabulary", () => {
    for (const message of [
      "function public.ensure_own_profile() does not exist",
      "Could not find the function public.send_message(p_body) in the schema cache",
      'new row for relation violates check constraint "x_check"',
      "value violates constraint",
      'invalid input syntax for type uuid: "abc"',
      "operator does not exist: uuid = text",
      "SQLSTATE 22P02",
      "there is no unique or exclusion constraint matching the ON CONFLICT specification",
    ]) {
      assert.equal(publicActionError(message), GENERIC, message);
    }
  });

  it("hides overly long messages", () => {
    assert.equal(publicActionError("a".repeat(141)), GENERIC);
  });

  it("keeps short, product-written messages", () => {
    for (const message of [
      "Enter the entity UUID.",
      "Invalid UUID",
      "That journal is not available.",
      "Too many attempts. Wait a few minutes.",
      "Sign in to follow this brand.",
    ]) {
      assert.equal(publicActionError(message), message, message);
    }
  });
});

describe("publicErrorMessage", () => {
  it("never echoes the raw message", () => {
    assert.equal(
      publicErrorMessage("function public.x() does not exist"),
      "This information is unavailable right now. Try again in a moment.",
    );
  });
});
