import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  bootstrapAdminHandles,
  bootstrapAdminUserIds,
  isBootstrapAdminByHandle,
  isBootstrapAdminById,
  isPlatformAdminOpenIgnored,
  isPlatformAdminOpenToSignedIn,
  isReservedOperatorHandle,
  mayBootstrapOperator,
} from "./bootstrap";

const OPERATOR_ID = "3f0c7c1e-6a4b-4b53-9a0e-2f5c1d7e8a90";
const OTHER_ID = "9b1d2e3f-4a5b-4c6d-8e7f-0a1b2c3d4e5f";

describe("open mode", () => {
  it("is closed when PLATFORM_ADMIN_OPEN is unset, in every runtime", () => {
    assert.equal(isPlatformAdminOpenToSignedIn({ NODE_ENV: "production" }), false);
    assert.equal(isPlatformAdminOpenToSignedIn({ NODE_ENV: "development" }), false);
    assert.equal(isPlatformAdminOpenToSignedIn({ NODE_ENV: "test" }), false);
    assert.equal(isPlatformAdminOpenToSignedIn({}), false);
  });

  it("is never honoured by a production build, whatever the variable says", () => {
    for (const value of ["true", "TRUE", "1", "on", " true "]) {
      assert.equal(isPlatformAdminOpenToSignedIn({ NODE_ENV: "production", PLATFORM_ADMIN_OPEN: value }), false, value);
      assert.equal(isPlatformAdminOpenIgnored({ NODE_ENV: "production", PLATFORM_ADMIN_OPEN: value }), true, value);
    }
  });

  it("needs an explicit opt-in outside production", () => {
    assert.equal(isPlatformAdminOpenToSignedIn({ NODE_ENV: "development", PLATFORM_ADMIN_OPEN: "true" }), true);
    assert.equal(isPlatformAdminOpenToSignedIn({ NODE_ENV: "development", PLATFORM_ADMIN_OPEN: "1" }), true);
    assert.equal(isPlatformAdminOpenIgnored({ NODE_ENV: "development", PLATFORM_ADMIN_OPEN: "true" }), false);
  });

  it("treats every other value as closed", () => {
    for (const value of ["false", "0", "off", "", "yes", "open", "enabled"]) {
      assert.equal(isPlatformAdminOpenToSignedIn({ NODE_ENV: "development", PLATFORM_ADMIN_OPEN: value }), false, value);
    }
  });
});

describe("bootstrap lists", () => {
  it("normalises handles and ids", () => {
    const env = { PLATFORM_ADMIN_HANDLES: " @DevTester , second ,, ", PLATFORM_ADMIN_USER_IDS: ` ${OPERATOR_ID.toUpperCase()} ,` };
    assert.deepEqual(bootstrapAdminHandles(env), ["devtester", "second"]);
    assert.deepEqual(bootstrapAdminUserIds(env), [OPERATOR_ID]);
  });

  it("matches ids exactly and handles case-insensitively", () => {
    const env = { PLATFORM_ADMIN_HANDLES: "devtester", PLATFORM_ADMIN_USER_IDS: OPERATOR_ID };
    assert.equal(isBootstrapAdminById(OPERATOR_ID, env), true);
    assert.equal(isBootstrapAdminById(OPERATOR_ID.toUpperCase(), env), true);
    assert.equal(isBootstrapAdminById(OTHER_ID, env), false);
    assert.equal(isBootstrapAdminById(null, env), false);
    assert.equal(isBootstrapAdminByHandle("@DevTester", env), true);
    assert.equal(isBootstrapAdminByHandle("someone-else", env), false);
    assert.equal(isBootstrapAdminByHandle("", env), false);
    assert.equal(isBootstrapAdminByHandle(null, env), false);
  });

  it("matches nobody when nothing is configured", () => {
    assert.equal(isBootstrapAdminById(OPERATOR_ID, {}), false);
    assert.equal(isBootstrapAdminByHandle("devtester", {}), false);
    assert.equal(mayBootstrapOperator({ userId: OPERATOR_ID, handle: "devtester", existingOperatorCount: 0 }, {}), false);
  });
});

describe("mayBootstrapOperator", () => {
  const env = { PLATFORM_ADMIN_HANDLES: "devtester", PLATFORM_ADMIN_USER_IDS: OPERATOR_ID };

  it("always admits a listed profile id", () => {
    assert.equal(mayBootstrapOperator({ userId: OPERATOR_ID, handle: "anything", existingOperatorCount: 0 }, env), true);
    assert.equal(mayBootstrapOperator({ userId: OPERATOR_ID, handle: "anything", existingOperatorCount: 7 }, env), true);
    assert.equal(mayBootstrapOperator({ userId: OPERATOR_ID, handle: null, existingOperatorCount: null }, env), true);
  });

  it("admits a listed handle only while no operator exists", () => {
    assert.equal(mayBootstrapOperator({ userId: OTHER_ID, handle: "DevTester", existingOperatorCount: 0 }, env), true);
    assert.equal(mayBootstrapOperator({ userId: OTHER_ID, handle: "DevTester", existingOperatorCount: 1 }, env), false);
  });

  it("fails closed when the operator count is unknown", () => {
    assert.equal(mayBootstrapOperator({ userId: OTHER_ID, handle: "DevTester", existingOperatorCount: null }, env), false);
  });

  it("refuses everyone else", () => {
    assert.equal(mayBootstrapOperator({ userId: OTHER_ID, handle: "someone-else", existingOperatorCount: 0 }, env), false);
    assert.equal(mayBootstrapOperator({ userId: OTHER_ID, handle: null, existingOperatorCount: 0 }, env), false);
  });
});

describe("isReservedOperatorHandle", () => {
  it("reserves handles listed for bootstrap so they cannot be claimed by someone else", () => {
    const env = { PLATFORM_ADMIN_HANDLES: "devtester, ops-lead" };
    assert.equal(isReservedOperatorHandle("ops-lead", env), true);
    assert.equal(isReservedOperatorHandle("@Ops-Lead", env), true);
    assert.equal(isReservedOperatorHandle("ordinary-person", env), false);
    assert.equal(isReservedOperatorHandle("ordinary-person", {}), false);
  });
});
