import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  availabilityPatchSchema,
  availabilityUpdates,
  columnNamedInError,
  isMissingProfileColumnError,
  PROFILE_OWNER_WRITABLE_COLUMNS,
  profileAboutUpdates,
  unsavedProfileMessage,
  updateOwnProfile,
} from "@/lib/data/profile-write";
import { aboutSchema } from "@/lib/domain/profile-schemas";
import { publicActionError } from "@/lib/public-error";

type Reply = { data: unknown; error: { message: string; code?: string } | null };

/** A stand-in for the PostgREST builder chain used by updateOwnProfile. */
function fakeClient(reply: Reply) {
  const calls: { table: string; updates: Record<string, unknown>; id: unknown }[] = [];
  const client = {
    from(table: string) {
      return {
        update(updates: Record<string, unknown>) {
          return {
            eq(_column: string, id: unknown) {
              return {
                select() {
                  calls.push({ table, updates, id });
                  return Promise.resolve(reply);
                },
              };
            },
          };
        },
      };
    },
  };
  return { client: client as unknown as SupabaseClient, calls };
}

const USER = "6f1c1f4e-6f63-4a59-9d7a-2b8f8a1a9c11";

describe("updateOwnProfile", () => {
  it("saves every requested column in one write and reports success only when a row changed", async () => {
    const { client, calls } = fakeClient({ data: [{ id: USER }], error: null });
    const result = await updateOwnProfile(client, USER, { activity_visible_to: "private", notify_social: false });
    assert.equal(result.error, null);
    assert.equal(calls.length, 1);
    assert.deepEqual(calls[0].updates, { activity_visible_to: "private", notify_social: false });
  });

  it("fails, naming the setting, when the database refuses a column (no partial retry)", async () => {
    const { client, calls } = fakeClient({
      data: null,
      error: { message: "Could not find the 'activity_visible_to' column of 'profiles' in the schema cache", code: "PGRST204" },
    });
    const result = await updateOwnProfile(client, USER, {
      about_visible_to: "public",
      activity_visible_to: "private",
    });
    assert.ok(result.error);
    assert.deepEqual(result.error.columns, ["activity_visible_to"]);
    assert.match(result.error.message, /activity visibility/);
    assert.match(result.error.message, /Nothing was changed/);
    assert.equal(calls.length, 1, "the write is not retried with a subset");
    // The message survives the public error scrubber used by fail().
    assert.equal(publicActionError(result.error.message), result.error.message);
  });

  it("names every requested setting when the database does not say which column it refused", async () => {
    const { client } = fakeClient({ data: null, error: { message: "permission denied for table profiles" } });
    const result = await updateOwnProfile(client, USER, { notify_messages: false, notify_social: true });
    assert.deepEqual(result.error?.columns, ["notify_messages", "notify_social"]);
    assert.match(result.error?.message ?? "", /message notifications, social notifications/);
  });

  it("treats an update that matched no row as a failure, not a silent success", async () => {
    const { client } = fakeClient({ data: [], error: null });
    const result = await updateOwnProfile(client, USER, { onboarding_step: 3 });
    assert.ok(result.error);
  });

  it("refuses columns the app never writes before contacting the database", async () => {
    const { client, calls } = fakeClient({ data: [{ id: USER }], error: null });
    const result = await updateOwnProfile(client, USER, { identity_verified: true, headline: "x" });
    assert.deepEqual(result.error?.columns, ["identity_verified"]);
    assert.equal(calls.length, 0);
  });

  it("does nothing for an empty update", async () => {
    const { client, calls } = fakeClient({ data: [], error: null });
    assert.equal((await updateOwnProfile(client, USER, {})).error, null);
    assert.equal(calls.length, 0);
  });
});

describe("profile write helpers", () => {
  it("recognises missing-column and permission errors", () => {
    assert.equal(isMissingProfileColumnError("Could not find the 'onboarding_step' column of 'profiles' in the schema cache"), true);
    assert.equal(isMissingProfileColumnError("permission denied for column specialisation"), true);
    assert.equal(isMissingProfileColumnError("That handle is already in use."), false);
    assert.deepEqual(columnNamedInError("permission denied for column notify_social", ["notify_social", "notify_messages"]), [
      "notify_social",
    ]);
    // A column name that is a prefix of another is not confused with it.
    assert.deepEqual(columnNamedInError("column state does not exist", ["state", "statement"]), ["state"]);
  });

  it("keeps long lists short enough for the action error budget", () => {
    const message = unsavedProfileMessage(PROFILE_OWNER_WRITABLE_COLUMNS.slice(0, 12));
    assert.ok(message.length <= 140, message);
    assert.equal(publicActionError(message), message);
  });
});

describe("profileAboutUpdates", () => {
  it("clears text and list fields that were emptied", () => {
    assert.deepEqual(
      profileAboutUpdates({ headline: "", about: "", city: " ", locality: "", state: "  ", languages: "", preferredWorkLocations: "", website: "" }),
      { headline: null, about: null, website: null, city: null, locality: null, state: null, languages: [], preferred_work_locations: [] },
    );
  });

  it("accepts a form with no professional title, and clears one that was set", () => {
    const form = aboutSchema.safeParse({ headline: "Carpenter", about: "", professionalTitle: "" });
    assert.ok(form.success);
    assert.equal(profileAboutUpdates(form.data).professional_title, null);
  });

  it("leaves absent fields untouched and never clears the name", () => {
    assert.deepEqual(profileAboutUpdates({ headline: "Site engineer", fullName: "" }), { headline: "Site engineer" });
  });

  it("splits lists and keeps booleans and audiences", () => {
    assert.deepEqual(
      profileAboutUpdates({
        languages: "Hindi, Kannada;English\n",
        willingToRelocate: false,
        willingToTravel: true,
        arrangement: "hybrid",
        aboutVisibleTo: "connections",
        locationVisibleTo: "private",
        emailVisibleTo: "none",
        professionalTitle: "engineer",
        fullName: "  Asha Rao ",
      }),
      {
        languages: ["Hindi", "Kannada", "English"],
        full_name: "Asha Rao",
        willing_to_relocate: false,
        willing_to_travel: true,
        arrangement: "hybrid",
        email_visible_to: "none",
        about_visible_to: "connections",
        location_visible_to: "private",
        professional_title: "engineer",
      },
    );
  });
});

describe("availabilityUpdates", () => {
  const parse = (input: unknown) => {
    const parsed = availabilityPatchSchema.safeParse(input);
    assert.ok(parsed.success);
    return availabilityUpdates(parsed.data);
  };

  it("changing only the status leaves rates, notice period and roles alone", () => {
    assert.deepEqual(parse({ availabilityStatus: "open_to_gigs" }), {
      updates: { availability_status: "open_to_gigs" },
      error: null,
    });
  });

  it("empty private fields from the edit form mean unchanged, not erased", () => {
    const result = parse({
      availabilityStatus: "open_to_jobs",
      occupationMode: "white_collar",
      city: "Pune",
      preferredRoles: "Site engineer, QS",
      dailyRateInr: "",
      monthlySalaryInr: "",
      noticePeriod: "",
    });
    assert.deepEqual(result.updates, {
      availability_status: "open_to_jobs",
      occupation_mode: "white_collar",
      city: "Pune",
      preferred_roles: ["Site engineer", "QS"],
    });
  });

  it("saves entered rates and clears only what is asked", () => {
    const result = parse({ dailyRateInr: "1,800", monthlySalaryInr: "45000", noticePeriod: "30 days", clear: [] });
    assert.deepEqual(result.updates, { daily_rate_inr: 1800, monthly_salary_inr: 45000, notice_period: "30 days" });
    const cleared = parse({ dailyRateInr: "1800", clear: ["dailyRateInr", "noticePeriod"] });
    assert.deepEqual(cleared.updates, { daily_rate_inr: null, notice_period: null });
  });

  it("clears the public city and roles when they were emptied", () => {
    assert.deepEqual(parse({ city: "", preferredRoles: "" }).updates, { city: null, preferred_roles: [] });
  });

  it("rejects rates that are not whole rupees instead of erasing them", () => {
    assert.equal(parse({ dailyRateInr: "12.5" }).error, "Enter rates in whole rupees, digits only.");
    assert.equal(parse({ monthlySalaryInr: "-4" }).error, "Enter rates in whole rupees, digits only.");
  });
});
