import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  certificationColumns,
  EDITABLE_CREDENTIAL_STATES,
  editableCredential,
  editableEducation,
  editableExperience,
  editableService,
  editableSkill,
  editableSkillFact,
  editableWorkPhoto,
  educationColumns,
  ENTRY_EDIT_GATES,
  ENTRY_EDITABLE_COLUMNS,
  ENTRY_NOT_EDITABLE,
  ENTRY_NOT_SAVED,
  experienceColumns,
  passesEntryGates,
  serviceColumns,
  skillColumns,
  skillFactColumns,
  updateOwnEntry,
  workPhotoColumns,
  yearsValue,
  type PassportEntryEdit,
  type PassportEntryTable,
} from "@/lib/data/profile-write";
import {
  certificationEditSchema,
  educationEditSchema,
  experienceEditSchema,
  portfolioItemEditSchema,
  profileServiceEditSchema,
  skillEditSchema,
  skillFactEditSchema,
} from "@/lib/domain/profile-schemas";
import { publicActionError } from "@/lib/public-error";
import type {
  Experience,
  ProfileCertification,
  ProfileEducation,
  ProfileService,
  ProfileSkill,
  VerificationState,
} from "@/lib/types/identity";

const ID = "0b6f7d1e-4c2a-4e8b-9a3f-2d5c8e1f6a70";
const OWNER = "5a1c9e3b-7d2f-4b6a-8c0e-1f3d5b7a9c2e";

const experience: Experience = {
  id: ID,
  profileId: OWNER,
  title: "Site engineer",
  organisationId: null,
  organisationNameText: "Kulkarni Builders",
  locationLabel: "Pune",
  startDate: "2021-04-01",
  endDate: "2023-03-31",
  isCurrent: false,
  source: "self_declared",
  responsibilities: ["Checked reinforcement before each pour", "Kept the daily site log"],
};

const skill: ProfileSkill = {
  id: ID,
  skillName: "Modular kitchen installation",
  verificationLevel: "self_declared",
  rating: null,
  yearsExperience: 6.5,
  category: "Joinery",
};

const service: ProfileService = {
  id: ID,
  profileId: OWNER,
  name: "False ceiling installation",
  description: "Gypsum and grid ceilings for flats and offices.",
  locations: ["Pune", "Pimpri-Chinchwad"],
  availabilityLabel: "Weekdays",
  category: "Interiors",
  pricingModel: "Per square foot",
};

const credential: ProfileCertification = {
  id: ID,
  name: "Scaffolding safety certificate",
  issuer: "National Safety Council",
  issueDate: "2022-06-15",
  expiryDate: null,
  credentialIdPublic: "NSC-4471",
  verificationState: "self_declared",
  category: "safety",
};

const education: ProfileEducation = {
  id: ID,
  institution: "Government Polytechnic, Pune",
  qualification: "Diploma",
  course: null,
  fieldOfStudy: "Civil engineering",
  startDate: "2014-07-01",
  endDate: "2017-05-31",
  credentialIdPublic: null,
};

const fact = {
  id: ID,
  skill_name: "Tile laying",
  proficiency: "Works without supervision",
  years_experience: 6,
  verified_projects: 0,
  tools_owned: ["Tile cutter", "Spirit level"],
};

const photo = {
  id: ID,
  image_url: "portfolio/5a1c9e3b/wardrobe.jpg",
  caption: "Wardrobe shutters fitted, 3 BHK flat",
  work_category: "Carpentry",
  location: null,
  supervisor_verified: false,
  brand_verified: false,
};

/** Every column a verification, an operator or the owner sets: an edit must never write one. */
const PROTECTED = [
  "id",
  "profile_id",
  "source",
  "verification_level",
  "verification_state",
  "verified_projects",
  "supervisor_verified",
  "brand_verified",
  "operator_entered",
  "public_visible",
  "image_url",
  "kind",
];

function editOf(entry: PassportEntryEdit | null): PassportEntryEdit {
  assert.ok(entry, "expected the entry to be editable");
  return entry;
}

describe("passport entry columns", () => {
  it("maps a role the way adding it always has", () => {
    assert.deepEqual(
      experienceColumns({
        title: "Site engineer",
        organisationName: "",
        locationLabel: "Pune",
        startDate: "2021-04-01",
        endDate: "2023-03-31",
        responsibilities: "Checked reinforcement; Kept the log\n\n  Trained helpers ",
        isCurrent: false,
      }),
      {
        title: "Site engineer",
        organisation_name_text: null,
        location_label: "Pune",
        start_date: "2021-04-01",
        end_date: "2023-03-31",
        is_current: false,
        responsibilities: ["Checked reinforcement", "Kept the log", "Trained helpers"],
      },
    );
  });

  it("treats a role with no end date, or ticked as current, as current with no end date", () => {
    const base = { title: "Foreman", organisationName: "", locationLabel: "", startDate: "", responsibilities: "" };
    assert.equal(experienceColumns({ ...base, endDate: "", isCurrent: false }).is_current, true);
    const ticked = experienceColumns({ ...base, endDate: "2024-01-31", isCurrent: true });
    assert.equal(ticked.is_current, true);
    assert.equal(ticked.end_date, null);
  });

  it("leaves an absent optional field alone and clears an empty one", () => {
    assert.deepEqual(skillColumns({ name: "Tiling" }, "skill-1"), { skill_id: "skill-1" });
    assert.deepEqual(skillColumns({ name: "Tiling", category: "", yearsExperience: "" }, "skill-1"), {
      skill_id: "skill-1",
      category: null,
      years_experience: null,
    });
    assert.deepEqual(educationColumns({ institution: "ITI Aundh" }), { institution: "ITI Aundh" });
    assert.deepEqual(educationColumns({ institution: "ITI Aundh", course: "", endDate: "2019-06-30" }), {
      institution: "ITI Aundh",
      course: null,
      end_date: "2019-06-30",
    });
  });

  it("reads years as a number, and anything else as no number", () => {
    assert.equal(yearsValue("6"), 6);
    assert.equal(yearsValue("6.5"), 6.5);
    assert.equal(yearsValue(""), null);
    assert.equal(yearsValue(undefined), null);
    assert.equal(yearsValue("about six"), null);
  });

  it("splits service places and site-skill tools, and keeps a service's category unless one is sent", () => {
    const columns = serviceColumns({ name: "Painting", description: "", locations: "Pune, Nashik;Thane\n", availabilityLabel: "" });
    assert.deepEqual(columns, { name: "Painting", description: null, locations: ["Pune", "Nashik", "Thane"], availability_label: null });
    assert.equal("category" in columns, false);
    assert.equal("pricing_model" in columns, false);
    assert.deepEqual(skillFactColumns({ skillName: "Tile laying", tools: "Tile cutter, spirit level", yearsExperience: "4" }), {
      skill_name: "Tile laying",
      years_experience: 4,
      tools_owned: ["Tile cutter", "spirit level"],
    });
  });

  it("never writes the photo, only the words around it", () => {
    assert.deepEqual(workPhotoColumns({ caption: "Kitchen", workCategory: "", location: "Pune" }), {
      caption: "Kitchen",
      work_category: null,
      location: "Pune",
    });
    assert.equal("image_url" in workPhotoColumns({ caption: "Kitchen" }), false);
  });
});

describe("which entries can be edited", () => {
  it("offers Edit on exactly the rows that offer Remove for roles, skills, site skills and work photos", () => {
    assert.ok(editableExperience(experience));
    assert.equal(editableExperience({ ...experience, source: "organisation_verified" }), null);
    assert.ok(editableSkill(skill));
    for (const level of ["community_endorsed", "employer_verified", "certification_verified", "tatva_verified"] as const) {
      assert.equal(editableSkill({ ...skill, verificationLevel: level }), null, level);
    }
    assert.ok(editableSkillFact(fact));
    assert.equal(editableSkillFact({ ...fact, verified_projects: 2 }), null);
    assert.ok(editableWorkPhoto(photo));
    assert.equal(editableWorkPhoto({ ...photo, supervisor_verified: true }), null);
    assert.equal(editableWorkPhoto({ ...photo, brand_verified: true }), null);
  });

  it("always offers Edit on services and education, which nobody verifies", () => {
    assert.equal(ENTRY_EDIT_GATES.profile_services.length, 0);
    assert.equal(ENTRY_EDIT_GATES.profile_education.length, 0);
    assert.equal(editableService(service).kind, "service");
    assert.equal(editableEducation(education).kind, "education");
  });

  it("keeps a credential's words once anyone has checked it or is checking it", () => {
    const states: VerificationState[] = ["verified", "pending", "expired", "revoked", "not_submitted", "self_declared"];
    for (const state of states) {
      const editable = editableCredential({ ...credential, verificationState: state }) !== null;
      assert.equal(editable, (EDITABLE_CREDENTIAL_STATES as readonly string[]).includes(state), state);
    }
    assert.equal(editableCredential({ ...credential, verificationState: "verified" }), null);
  });

  it("checks rows by their database columns, so a missing or odd value never passes", () => {
    assert.equal(passesEntryGates("professional_experiences", {}), false);
    assert.equal(passesEntryGates("profile_certifications", { verification_state: null }), false);
    assert.equal(passesEntryGates("skill_passport_facts", { verified_projects: "0" }), false);
    assert.equal(passesEntryGates("profile_services", {}), true);
  });
});

describe("prefilled edit windows", () => {
  it("prefill every field, so saving without a change keeps the entry as it is", () => {
    const role = editOf(editableExperience(experience));
    if (role.kind !== "experience") throw new Error("expected a role");
    assert.deepEqual(experienceColumns(role.values), {
      title: "Site engineer",
      organisation_name_text: "Kulkarni Builders",
      location_label: "Pune",
      start_date: "2021-04-01",
      end_date: "2023-03-31",
      is_current: false,
      responsibilities: experience.responsibilities,
    });

    const listed = editOf(editableSkill(skill));
    if (listed.kind !== "skill") throw new Error("expected a skill");
    assert.deepEqual(skillColumns(listed.values, "skill-1"), { skill_id: "skill-1", category: "Joinery", years_experience: 6.5 });

    const offered = editableService(service);
    if (offered.kind !== "service") throw new Error("expected a service");
    assert.deepEqual(serviceColumns(offered.values), {
      name: service.name,
      description: service.description,
      locations: service.locations,
      availability_label: "Weekdays",
    });

    const held = editOf(editableCredential(credential));
    if (held.kind !== "certification") throw new Error("expected a credential");
    assert.deepEqual(certificationColumns(held.values), {
      name: credential.name,
      issuer: credential.issuer,
      issue_date: "2022-06-15",
      expiry_date: null,
      credential_id_public: "NSC-4471",
      category: "safety",
    });

    const studied = editableEducation(education);
    if (studied.kind !== "education") throw new Error("expected education");
    assert.deepEqual(educationColumns(studied.values), {
      institution: education.institution,
      qualification: "Diploma",
      course: null,
      field_of_study: "Civil engineering",
      start_date: "2014-07-01",
      end_date: "2017-05-31",
      credential_id_public: null,
    });

    const site = editOf(editableSkillFact(fact));
    if (site.kind !== "skillFact") throw new Error("expected a site skill");
    assert.deepEqual(skillFactColumns(site.values), {
      skill_name: "Tile laying",
      years_experience: 6,
      tools_owned: ["Tile cutter", "Spirit level"],
      proficiency: "Works without supervision",
    });

    const work = editOf(editableWorkPhoto(photo));
    if (work.kind !== "workPhoto") throw new Error("expected a work photo");
    assert.equal(work.imageUrl, photo.image_url);
    assert.deepEqual(workPhotoColumns(work.values), { caption: photo.caption, work_category: "Carpentry", location: null });
  });

  it("puts a current role's dates and a timestamp into the shape a date field takes", () => {
    const role = editOf(editableExperience({ ...experience, isCurrent: true, startDate: "2021-04-01T00:00:00+00:00" }));
    if (role.kind !== "experience") throw new Error("expected a role");
    assert.equal(role.values.startDate, "2021-04-01");
    assert.equal(role.values.endDate, "");
    assert.equal(role.values.isCurrent, true);
  });

  it("start a site skill with no tools when none were saved", () => {
    const site = editOf(editableSkillFact({ ...fact, tools_owned: null, years_experience: null, proficiency: null }));
    if (site.kind !== "skillFact") throw new Error("expected a site skill");
    assert.deepEqual(site.values, { skillName: "Tile laying", yearsExperience: "", tools: "", proficiency: "" });
  });

  it("pass the add rules once the id is added, and nothing else gets through", () => {
    const pairs = [
      [experienceEditSchema, editableExperience(experience)],
      [skillEditSchema, editableSkill(skill)],
      [profileServiceEditSchema, editableService(service)],
      [certificationEditSchema, editableCredential(credential)],
      [educationEditSchema, editableEducation(education)],
      [skillFactEditSchema, editableSkillFact(fact)],
      [portfolioItemEditSchema, editableWorkPhoto(photo)],
    ] as const;
    for (const [schema, entry] of pairs) {
      const edit = editOf(entry);
      assert.equal(schema.safeParse({ ...edit.values, id: edit.id }).success, true, edit.kind);
      assert.equal(schema.safeParse({ ...edit.values }).success, false, `${edit.kind} without an id`);
      assert.equal(schema.safeParse({ ...edit.values, id: "row-1" }).success, false, `${edit.kind} with a bad id`);
    }
    const parsed = portfolioItemEditSchema.parse({ id: ID, caption: "Kitchen", imageUrl: "portfolio/other.jpg" });
    assert.equal("imageUrl" in parsed, false);
    assert.equal(experienceEditSchema.safeParse({ ...editOf(editableExperience(experience)).values, id: ID, title: "X" }).success, false);
  });
});

describe("what an edit may write", () => {
  const tables = Object.keys(ENTRY_EDITABLE_COLUMNS) as PassportEntryTable[];

  it("never includes a verification, owner or photo column", () => {
    for (const table of tables) {
      for (const column of ENTRY_EDITABLE_COLUMNS[table]) {
        assert.equal(PROTECTED.includes(column), false, `${table}.${column}`);
      }
      for (const gate of ENTRY_EDIT_GATES[table]) {
        assert.equal(ENTRY_EDITABLE_COLUMNS[table].includes(gate.column), false, `${table} gate ${gate.column}`);
      }
    }
  });

  it("covers every column the edit windows produce", () => {
    const produced: Record<PassportEntryTable, Record<string, unknown>> = {
      professional_experiences: experienceColumns({
        title: "Foreman",
        organisationName: "",
        locationLabel: "",
        startDate: "",
        endDate: "",
        responsibilities: "",
        isCurrent: true,
      }),
      profile_skills: skillColumns({ name: "Tiling", category: "Floors", yearsExperience: "3" }, "skill-1"),
      profile_services: serviceColumns({ name: "Painting", description: "", locations: "", availabilityLabel: "", category: "", pricingModel: "" }),
      profile_certifications: certificationColumns({ name: "Licence", issuer: "", issueDate: "", expiryDate: "", credentialIdPublic: "", category: "licence" }),
      profile_education: educationColumns({ institution: "ITI", qualification: "", course: "", fieldOfStudy: "", startDate: "", endDate: "", credentialIdPublic: "" }),
      skill_passport_facts: skillFactColumns({ skillName: "Tiling", yearsExperience: "", tools: "", proficiency: "" }),
      work_portfolio_items: workPhotoColumns({ caption: "", workCategory: "", location: "" }),
    };
    for (const table of tables) {
      for (const column of Object.keys(produced[table])) {
        assert.ok(ENTRY_EDITABLE_COLUMNS[table].includes(column), `${table}.${column}`);
      }
    }
  });
});

type Filter = [op: "eq" | "in", column: string, value: unknown];
type Reply = { data: unknown; error: { message: string; code?: string } | null };

/** A stand-in for the PostgREST builder chain used by updateOwnEntry. */
function fakeClient(reply: Reply) {
  const calls: { table: string; updates: Record<string, unknown>; filters: Filter[]; select?: string }[] = [];
  const chain = (call: (typeof calls)[number]) => ({
    eq(column: string, value: unknown) {
      call.filters.push(["eq", column, value]);
      return chain(call);
    },
    in(column: string, values: unknown[]) {
      call.filters.push(["in", column, values]);
      return chain(call);
    },
    select(columns: string) {
      call.select = columns;
      return Promise.resolve(reply);
    },
  });
  const client = {
    from(table: string) {
      return {
        update(updates: Record<string, unknown>) {
          const call = { table, updates, filters: [] as Filter[] };
          calls.push(call);
          return chain(call);
        },
      };
    },
  } as unknown as SupabaseClient;
  return { client, calls };
}

describe("updateOwnEntry", () => {
  it("updates only the member's own row, and only while it is still unverified", async () => {
    const { client, calls } = fakeClient({ data: [{ id: ID }], error: null });
    const result = await updateOwnEntry(client, "work_portfolio_items", OWNER, ID, { caption: "Kitchen" });
    assert.deepEqual(result, { error: null });
    assert.deepEqual(calls, [
      {
        table: "work_portfolio_items",
        updates: { caption: "Kitchen" },
        filters: [
          ["eq", "id", ID],
          ["eq", "profile_id", OWNER],
          ["eq", "supervisor_verified", false],
          ["eq", "brand_verified", false],
        ],
        select: "id",
      },
    ]);
  });

  it("repeats each table's gate on the update", async () => {
    const expected: Record<PassportEntryTable, Filter[]> = {
      professional_experiences: [["eq", "source", "self_declared"]],
      profile_skills: [["eq", "verification_level", "self_declared"]],
      profile_services: [],
      profile_certifications: [["in", "verification_state", ["self_declared", "not_submitted"]]],
      profile_education: [],
      skill_passport_facts: [["eq", "verified_projects", 0]],
      work_portfolio_items: [
        ["eq", "supervisor_verified", false],
        ["eq", "brand_verified", false],
      ],
    };
    for (const table of Object.keys(expected) as PassportEntryTable[]) {
      const { client, calls } = fakeClient({ data: [{ id: ID }], error: null });
      const column = ENTRY_EDITABLE_COLUMNS[table][0];
      await updateOwnEntry(client, table, OWNER, ID, { [column]: "x" });
      assert.deepEqual(calls[0]?.filters.slice(2), expected[table], table);
    }
  });

  it("says so when no row changed, in words a member can read", async () => {
    const { client } = fakeClient({ data: [], error: null });
    const result = await updateOwnEntry(client, "professional_experiences", OWNER, ID, { title: "Foreman" });
    assert.deepEqual(result, { error: { message: ENTRY_NOT_EDITABLE } });
    assert.equal(publicActionError(ENTRY_NOT_EDITABLE), ENTRY_NOT_EDITABLE);
    assert.equal(publicActionError(ENTRY_NOT_SAVED), ENTRY_NOT_SAVED);
  });

  it("refuses verification, owner and unknown columns before asking the database", async () => {
    for (const columns of [
      { source: "organisation_verified" },
      { title: "Foreman", source: "self_declared" },
      { profile_id: OWNER },
      { verified_projects: 3 },
      {},
    ]) {
      const { client, calls } = fakeClient({ data: [{ id: ID }], error: null });
      const result = await updateOwnEntry(client, "professional_experiences", OWNER, ID, columns);
      assert.deepEqual(result, { error: { message: ENTRY_NOT_SAVED } }, JSON.stringify(columns));
      assert.equal(calls.length, 0);
    }
  });

  it("passes on a database error with its code, so a repeated skill can be named", async () => {
    const { client } = fakeClient({ data: null, error: { message: "duplicate key value violates unique constraint", code: "23505" } });
    const result = await updateOwnEntry(client, "profile_skills", OWNER, ID, { skill_id: "skill-2" });
    assert.deepEqual(result, { error: { message: "duplicate key value violates unique constraint", code: "23505" } });
  });
});
