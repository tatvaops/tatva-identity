import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  ORG_STAFF_ROLES,
  orgStaffMembershipFilter,
  orgStaffRecipients,
  type OrgMembershipRow,
} from "@/lib/domain/org-staff-recipients";

const OWNER = "11111111-1111-4111-8111-111111111111";
const ADMIN = "22222222-2222-4222-8222-222222222222";
const RECRUITER = "33333333-3333-4333-8333-333333333333";
const MEMBER = "44444444-4444-4444-8444-444444444444";
const INVITED = "55555555-5555-4555-8555-555555555555";
const FORMER = "66666666-6666-4666-8666-666666666666";
const APPLICANT = "77777777-7777-4777-8777-777777777777";
const CREATOR = "88888888-8888-4888-8888-888888888888";

function row(
  profileId: string | null,
  orgRole: string | null,
  inviteStatus: string | null = "active",
  visibility = "public",
): OrgMembershipRow {
  return { profile_id: profileId, org_role: orgRole, invite_status: inviteStatus, visibility };
}

describe("orgStaffRecipients", () => {
  it("tells owners, admins and recruiters, private memberships included", () => {
    const members = [
      row(OWNER, "owner", "active", "private"),
      row(ADMIN, "admin"),
      row(RECRUITER, "recruiter", "active", "private"),
      row(MEMBER, "member", "active", "private"),
    ];
    assert.deepEqual(orgStaffRecipients({ members }), [OWNER, ADMIN, RECRUITER]);
  });

  it("leaves out invited and former staff", () => {
    const members = [row(INVITED, "admin", "invited"), row(FORMER, "owner", "left"), row(RECRUITER, "recruiter")];
    assert.deepEqual(orgStaffRecipients({ members }), [RECRUITER]);
  });

  it("adds the creator only while they are still an active member", () => {
    assert.deepEqual(
      orgStaffRecipients({ members: [row(OWNER, "owner"), row(CREATOR, "member", "active", "private")], createdBy: CREATOR }),
      [OWNER, CREATOR],
    );
    assert.deepEqual(orgStaffRecipients({ members: [row(OWNER, "owner"), row(CREATOR, "member", "left")], createdBy: CREATOR }), [
      OWNER,
    ]);
    assert.deepEqual(orgStaffRecipients({ members: [row(OWNER, "owner"), row(CREATOR, "owner", "invited")], createdBy: CREATOR }), [
      OWNER,
    ]);
    assert.deepEqual(orgStaffRecipients({ members: [row(OWNER, "owner")], createdBy: CREATOR }), [OWNER]);
  });

  it("names each person once and never the person who applied", () => {
    const members = [row(OWNER, "owner"), row(OWNER, "admin"), row(RECRUITER, "recruiter"), row(APPLICANT, "recruiter")];
    assert.deepEqual(orgStaffRecipients({ members, createdBy: OWNER, actorId: APPLICANT }), [OWNER, RECRUITER]);
    assert.deepEqual(orgStaffRecipients({ members: [row(CREATOR, "member")], createdBy: CREATOR, actorId: CREATOR }), []);
  });

  it("skips rows without a profile, a role it does not know, or a status", () => {
    const members = [row(null, "owner"), row("", "admin"), row(MEMBER, "editor"), row(ADMIN, null), row(INVITED, "owner", null)];
    assert.deepEqual(orgStaffRecipients({ members }), []);
  });
});

describe("orgStaffMembershipFilter", () => {
  it("asks for the staff roles, plus the creator's own row whatever its role", () => {
    assert.deepEqual([...ORG_STAFF_ROLES], ["owner", "admin", "recruiter"]);
    assert.equal(orgStaffMembershipFilter(null), "org_role.in.(owner,admin,recruiter)");
    assert.equal(orgStaffMembershipFilter(CREATOR), `org_role.in.(owner,admin,recruiter),profile_id.eq.${CREATOR}`);
  });

  it("puts nothing but a uuid into the filter", () => {
    for (const value of ["", "x),profile_id.neq.(y", `${CREATOR},org_role.eq.member`, undefined]) {
      assert.equal(orgStaffMembershipFilter(value), "org_role.in.(owner,admin,recruiter)", String(value));
    }
  });
});
