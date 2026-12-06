import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  asOrgRole,
  canEditOrganisation,
  canManageMembers,
  canPostListings,
  invitableRoles,
  isWholeStarRating,
  LAST_OWNER_MESSAGE,
  projectLinkRoleLabel,
  projectSlugFromInput,
  removalRefusal,
  roleChangeRefusal,
} from "@/lib/domain/org-permissions";

const member = (role: "owner" | "admin" | "recruiter" | "member", extra: Partial<{ isSelf: boolean; isLastActiveOwner: boolean; status: string }> = {}) => ({
  role,
  status: extra.status ?? "active",
  isSelf: extra.isSelf ?? false,
  isLastActiveOwner: extra.isLastActiveOwner ?? false,
});

describe("organisation role matrix", () => {
  it("recruiters post listings but do not edit the organisation or its members", () => {
    assert.equal(canPostListings("recruiter"), true);
    assert.equal(canEditOrganisation("recruiter"), false);
    assert.equal(canManageMembers("recruiter"), false);
    assert.deepEqual(invitableRoles("recruiter"), []);
  });

  it("owners and admins edit details and invite, never as owner", () => {
    for (const role of ["owner", "admin"] as const) {
      assert.equal(canEditOrganisation(role), true);
      assert.equal(canManageMembers(role), true);
      assert.deepEqual(invitableRoles(role), ["admin", "recruiter", "member"]);
    }
    assert.equal(canPostListings("member"), false);
    assert.equal(canEditOrganisation(null), false);
  });

  it("parses roles strictly", () => {
    assert.equal(asOrgRole("admin"), "admin");
    assert.equal(asOrgRole("superuser"), null);
    assert.equal(asOrgRole(undefined), null);
  });
});

describe("role changes", () => {
  it("only owners change other people's roles", () => {
    assert.equal(roleChangeRefusal("owner", member("member"), "admin"), null);
    assert.equal(roleChangeRefusal("owner", member("admin"), "owner"), null);
    assert.equal(roleChangeRefusal("admin", member("member"), "recruiter"), "Only an owner can change roles.");
    assert.equal(roleChangeRefusal("recruiter", member("member"), "admin"), "Only an owner can change roles.");
  });

  it("anyone may step down but not up", () => {
    assert.equal(roleChangeRefusal("admin", member("admin", { isSelf: true }), "member"), null);
    assert.equal(roleChangeRefusal("recruiter", member("recruiter", { isSelf: true }), "member"), null);
    assert.equal(roleChangeRefusal("member", member("member", { isSelf: true }), "admin"), "Only an owner can change roles.");
  });

  it("the last active owner cannot be demoted, even by themselves", () => {
    assert.equal(roleChangeRefusal("owner", member("owner", { isSelf: true, isLastActiveOwner: true }), "admin"), LAST_OWNER_MESSAGE);
  });
});

describe("removing members", () => {
  it("admins remove non-owners; only owners remove owners", () => {
    assert.equal(removalRefusal("admin", member("recruiter")), null);
    assert.equal(removalRefusal("admin", member("owner")), "Only an owner can remove another owner.");
    assert.equal(removalRefusal("owner", member("owner")), null);
    assert.equal(removalRefusal("recruiter", member("member")), "Only organisation owners and admins can remove members.");
  });

  it("anyone can leave except the last active owner", () => {
    assert.equal(removalRefusal("member", member("member", { isSelf: true })), null);
    assert.equal(removalRefusal("owner", member("owner", { isSelf: true, isLastActiveOwner: true })), LAST_OWNER_MESSAGE);
  });
});

describe("review and project helpers", () => {
  it("accepts whole-star ratings only", () => {
    assert.equal(isWholeStarRating(5), true);
    assert.equal(isWholeStarRating(1), true);
    assert.equal(isWholeStarRating(4.5), false);
    assert.equal(isWholeStarRating(0), false);
    assert.equal(isWholeStarRating("5"), false);
  });

  it("reads a project slug from a slug or a link", () => {
    assert.equal(projectSlugFromInput("lakeside-tower-1a2b3c4d"), "lakeside-tower-1a2b3c4d");
    assert.equal(projectSlugFromInput("https://identiti.example/projects/Lakeside-Tower-1a2b?tab=people"), "lakeside-tower-1a2b");
    assert.equal(projectSlugFromInput("  "), null);
    assert.equal(projectSlugFromInput("../etc/passwd"), null);
  });

  it("labels project roles", () => {
    assert.equal(projectLinkRoleLabel("main_contractor"), "Main contractor");
    assert.equal(projectLinkRoleLabel("unknown"), "unknown");
  });
});
