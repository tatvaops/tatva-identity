import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import {
  WHATSAPP_SIGNIN_FLAG,
  chooseSignInChannel,
  forwardedFromElsewhere,
  localCodePhoneAllowed,
  localCodePhones,
  localCodesOptedIn,
  reportSessionsNotConfigured,
  signInChannel,
  signInPauseReason,
  whatsappSignInEnabled,
  whatsappSwitchOverride,
  whatsappSwitchOverrideNote,
} from "@/lib/auth/whatsapp-switch";
import { FEATURE_REGISTRY } from "@/lib/features/registry";
import { featureEnabled, resolveFeatureFlags } from "@/lib/features/resolve";

const localDev = {
  sessionsConfigured: true,
  whatsappSwitch: false,
  visionConfigured: true,
  nodeEnv: "development",
  localOptIn: true,
  forwarded: false,
};

function headerBag(values: Record<string, string>) {
  const lower = Object.fromEntries(Object.entries(values).map(([key, value]) => [key.toLowerCase(), value]));
  return { get: (name: string) => lower[name.toLowerCase()] ?? null };
}

/** A made-up Supabase project. Its keys are fake: unsigned and JWT-shaped, only the ref and role matter. */
const PROJECT = "switchtestproject000";
/** Without `role`, the token carries no role claim at all. */
function fakeKey(ref: string, role?: string) {
  const part = (value: object) => Buffer.from(JSON.stringify(value)).toString("base64url");
  return `${part({ alg: "none" })}.${part({ ref, role })}.sig`;
}
const SESSIONS_OK = {
  NEXT_PUBLIC_SUPABASE_URL: `https://${PROJECT}.supabase.co`,
  NEXT_PUBLIC_SUPABASE_ANON_KEY: fakeKey(PROJECT, "anon"),
  SUPABASE_SERVICE_ROLE_KEY: fakeKey(PROJECT, "service_role"),
};
/** Service-role keys no session can start with here, the project's own anon key and a role-less token included. */
const UNUSABLE_KEYS = [
  undefined,
  "",
  "   ",
  "sb_secret_fake_0000000000000000000000",
  fakeKey("anotherproject000000", "service_role"),
  fakeKey(PROJECT, "anon"),
  fakeKey(PROJECT),
];

/** Runs `run` and returns the lines it logged at error level, without printing them. */
async function errorLines(run: () => Promise<void> | void): Promise<string[]> {
  const lines: string[] = [];
  const realError = console.error;
  console.error = (...args: unknown[]) => {
    lines.push(args.map(String).join(" "));
  };
  try {
    await run();
  } finally {
    console.error = realError;
  }
  return lines;
}

/** Runs `run` with these variables (undefined removes one), then puts the old values back. */
async function withEnv(vars: Record<string, string | undefined>, run: () => Promise<void> | void) {
  const env = process.env as Record<string, string | undefined>;
  const saved = Object.fromEntries(Object.keys(vars).map((name) => [name, env[name]]));
  const apply = (values: Record<string, string | undefined>) => {
    for (const [name, value] of Object.entries(values)) {
      if (value === undefined) delete env[name];
      else env[name] = value;
    }
  };
  apply(vars);
  try {
    await run();
  } finally {
    apply(saved);
  }
}

describe("WhatsApp sign-in switch", () => {
  it("is on by default, so sign-in works until an operator pauses it", () => {
    const entry = FEATURE_REGISTRY.find((feature) => feature.key === WHATSAPP_SIGNIN_FLAG);
    assert.equal(entry?.defaultEnabled, true);
    assert.ok(entry?.sensitive, "the console asks before changing it and an area's All on / All off leaves it alone");
    assert.equal(featureEnabled(resolveFeatureFlags([], FEATURE_REGISTRY), WHATSAPP_SIGNIN_FLAG), true);
    assert.equal(
      featureEnabled(resolveFeatureFlags([{ key: WHATSAPP_SIGNIN_FLAG, enabled: false }], FEATURE_REGISTRY), WHATSAPP_SIGNIN_FLAG),
      false,
    );
  });

  it("lets the environment force it either way without reading the stored switch", async () => {
    assert.equal(await whatsappSignInEnabled({ IDENTITI_WHATSAPP_SIGNIN: "off" }), false);
    assert.equal(await whatsappSignInEnabled({ IDENTITI_WHATSAPP_SIGNIN: " OFF " }), false);
    assert.equal(await whatsappSignInEnabled({ IDENTITI_WHATSAPP_SIGNIN: "on" }), true);
  });
});

describe("sign-in channel", () => {
  it("uses WhatsApp only when the switch is on and Tatva Vision is configured", () => {
    const production = { sessionsConfigured: true, host: "identiti.example", nodeEnv: "production" };
    assert.equal(chooseSignInChannel({ ...production, whatsappSwitch: true, visionConfigured: true }), "whatsapp");
    assert.equal(chooseSignInChannel({ ...production, whatsappSwitch: true, visionConfigured: false }), "off");
  });

  it("offers no channel at all while no session can start, whatever the switch says", () => {
    assert.equal(
      chooseSignInChannel({ sessionsConfigured: false, whatsappSwitch: true, visionConfigured: true, host: "identiti.example", nodeEnv: "production" }),
      "off",
    );
    assert.equal(chooseSignInChannel({ ...localDev, sessionsConfigured: false, host: "localhost:3100" }), "off");
  });

  it("shows on-screen codes only on an opted-in local development server", () => {
    assert.equal(chooseSignInChannel({ ...localDev, host: "localhost:3100" }), "local");
    assert.equal(chooseSignInChannel({ ...localDev, host: "127.0.0.1:3000" }), "local");
  });

  it("never offers on-screen codes without the explicit opt-in, whatever the Host header says", () => {
    assert.equal(chooseSignInChannel({ ...localDev, localOptIn: false, host: "localhost:3100" }), "off");
    assert.equal(
      chooseSignInChannel({ sessionsConfigured: true, whatsappSwitch: false, visionConfigured: true, host: "localhost:3100", nodeEnv: "development" }),
      "off",
    );
  });

  it("refuses on-screen codes when a proxy reports a visitor elsewhere", () => {
    assert.equal(chooseSignInChannel({ ...localDev, forwarded: true, host: "localhost:3100" }), "off");
  });

  it("pauses mobile sign-in elsewhere while WhatsApp is off", () => {
    assert.equal(chooseSignInChannel({ ...localDev, host: "localhost:3000", nodeEnv: "production" }), "off");
    assert.equal(chooseSignInChannel({ ...localDev, host: "identiti.example" }), "off");
  });
});

describe("sign-in pause while no session can start", () => {
  const realFetch = globalThis.fetch;
  /** Requests these tests tried. IDENTITI_WHATSAPP_SIGNIN is always set, so not even the stored switch is read. */
  const attempted: string[] = [];

  before(() => {
    globalThis.fetch = (async (input: RequestInfo | URL) => {
      attempted.push(String(input instanceof Request ? input.url : input));
      throw new Error("Unexpected request in a unit test");
    }) as typeof fetch;
  });

  after(() => {
    globalThis.fetch = realFetch;
    assert.deepEqual(attempted, [], "nothing was fetched");
  });

  it("logs one error for many page views, naming the case and never the key", async () => {
    // Start from a report an hour ago, whatever an earlier test logged, so the next paused page view reports.
    await errorLines(() => {
      reportSessionsNotConfigured(Date.now() - 60 * 60_000);
    });
    const anonKey = fakeKey(PROJECT, "anon");
    const lines = await errorLines(() =>
      withEnv({ ...SESSIONS_OK, SUPABASE_SERVICE_ROLE_KEY: anonKey, IDENTITI_WHATSAPP_SIGNIN: "on" }, async () => {
        for (let view = 0; view < 3; view += 1) assert.equal(await signInChannel("identiti.example"), "off");
      }),
    );
    assert.equal(lines.length, 1, "one line for the three page views");
    const entry = JSON.parse(lines[0]) as Record<string, unknown>;
    assert.equal(entry.level, "error");
    assert.equal(entry.event, "auth.session_not_configured");
    assert.equal(entry.sign_in, "paused");
    assert.equal(entry.service_role_key_status, "not_service_role");
    assert.equal(entry.supabase_configured, true);
    assert.doesNotMatch(lines[0], /eyJ/, "no key in the log");
  });

  it("is off with not_configured without a usable service-role key, even with sign-in forced on", async () => {
    for (const key of UNUSABLE_KEYS) {
      await withEnv({ ...SESSIONS_OK, SUPABASE_SERVICE_ROLE_KEY: key, IDENTITI_WHATSAPP_SIGNIN: "on", TATVA_VISION_OTP_ENABLED: undefined }, async () => {
        const channel = await signInChannel("identiti.example");
        assert.equal(channel, "off", JSON.stringify(key));
        assert.equal(signInPauseReason(channel), "not_configured", JSON.stringify(key));
      });
    }
  });

  it("pauses on-screen codes on an opted-in development server too", async () => {
    const localDevEnv = { IDENTITI_WHATSAPP_SIGNIN: "off", IDENTITI_LOCAL_OTP: "on", NODE_ENV: "development", TATVA_VISION_OTP_ENABLED: undefined };
    await withEnv({ ...SESSIONS_OK, ...localDevEnv, SUPABASE_SERVICE_ROLE_KEY: undefined }, async () => {
      const channel = await signInChannel("localhost:3100", headerBag({}));
      assert.equal(channel, "off");
      assert.equal(signInPauseReason(channel), "not_configured");
    });
  });

  it("offers the usual channels as soon as the key is usable, with no switch to flip", async () => {
    await withEnv({ ...SESSIONS_OK, IDENTITI_WHATSAPP_SIGNIN: "on", TATVA_VISION_OTP_ENABLED: undefined }, async () => {
      const channel = await signInChannel("identiti.example");
      assert.equal(channel, "whatsapp");
      assert.equal(signInPauseReason(channel), null);
    });
    const localDevEnv = { IDENTITI_WHATSAPP_SIGNIN: "off", IDENTITI_LOCAL_OTP: "on", NODE_ENV: "development", TATVA_VISION_OTP_ENABLED: undefined };
    await withEnv({ ...SESSIONS_OK, ...localDevEnv }, async () => {
      const channel = await signInChannel("localhost:3100", headerBag({}));
      assert.equal(channel, "local");
      assert.equal(signInPauseReason(channel), null);
    });
  });

  it("keeps switched_off for a pause that has nothing to do with sessions", async () => {
    await withEnv({ ...SESSIONS_OK, IDENTITI_WHATSAPP_SIGNIN: "off", IDENTITI_LOCAL_OTP: undefined }, async () => {
      const channel = await signInChannel("identiti.example");
      assert.equal(channel, "off");
      assert.equal(signInPauseReason(channel), "switched_off");
    });
  });

  it("puts not_configured first, whatever the channel says", () => {
    assert.equal(signInPauseReason("off", false), "not_configured");
    assert.equal(signInPauseReason("whatsapp", false), "not_configured");
    assert.equal(signInPauseReason("off", true), "switched_off");
    assert.equal(signInPauseReason("whatsapp", true), null);
    assert.equal(signInPauseReason("local", true), null);
  });

  // Last in this file to report: it leaves the window a day ahead, so nothing after it logs.
  it("reports again once 10 minutes have passed", async () => {
    const start = Date.now() + 24 * 60 * 60_000;
    const lines = await errorLines(() => {
      assert.equal(reportSessionsNotConfigured(start), true);
      assert.equal(reportSessionsNotConfigured(start + 9 * 60_000), false);
      assert.equal(reportSessionsNotConfigured(start + 10 * 60_000), true);
    });
    assert.equal(lines.length, 2);
  });
});

describe("local code guards", () => {
  it("reads the opt-in from the environment only when it is plainly on", () => {
    assert.equal(localCodesOptedIn({ IDENTITI_LOCAL_OTP: "on" }), true);
    assert.equal(localCodesOptedIn({ IDENTITI_LOCAL_OTP: "TRUE" }), true);
    assert.equal(localCodesOptedIn({ IDENTITI_LOCAL_OTP: "yes please" }), false);
    assert.equal(localCodesOptedIn({}), false);
  });

  it("refuses every number while the phone list is unset or empty (fails closed)", () => {
    assert.equal(localCodePhoneAllowed("9000000001", {}), false);
    assert.equal(localCodePhoneAllowed("9876543210", { IDENTITI_LOCAL_OTP_PHONES: "" }), false);
    assert.equal(localCodePhoneAllowed("9876543210", { IDENTITI_LOCAL_OTP_PHONES: "  " }), false);
    assert.equal(localCodePhoneAllowed("9876543210", { IDENTITI_LOCAL_OTP_PHONES: " , ; " }), false);
    assert.deepEqual(localCodePhones({}), []);
    assert.deepEqual(localCodePhones({ IDENTITI_LOCAL_OTP_PHONES: "+91 98765 43210; nope, 09123456780" }), ["9876543210", "9123456780"]);
  });

  it("limits on-screen codes to the listed numbers", () => {
    const env = { IDENTITI_LOCAL_OTP_PHONES: "+91 98765 43210, 09123456780" };
    assert.equal(localCodePhoneAllowed("9876543210", env), true);
    assert.equal(localCodePhoneAllowed("9123456780", env), true);
    assert.equal(localCodePhoneAllowed("9000000001", env), false);
    assert.equal(localCodePhoneAllowed("9000000001", { IDENTITI_LOCAL_OTP_PHONES: "not a number" }), false);
  });

  it("treats a visitor reported on another address as forwarded", () => {
    assert.equal(forwardedFromElsewhere(null), false);
    assert.equal(forwardedFromElsewhere(headerBag({ "x-forwarded-for": "::1" })), false);
    assert.equal(forwardedFromElsewhere(headerBag({ "x-forwarded-for": "::ffff:127.0.0.1", "x-forwarded-host": "localhost:3100" })), false);
    assert.equal(forwardedFromElsewhere(headerBag({ "x-forwarded-for": "127.0.0.1:52344", "x-forwarded-host": "[::1]:3100" })), false);
    assert.equal(forwardedFromElsewhere(headerBag({ "x-forwarded-for": "192.168.1.8" })), true);
    assert.equal(forwardedFromElsewhere(headerBag({ "x-forwarded-for": "127.0.0.1, 203.0.113.9" })), true);
    assert.equal(forwardedFromElsewhere(headerBag({ "x-forwarded-host": "abc.ngrok.app" })), true);
    assert.equal(forwardedFromElsewhere(headerBag({ "cf-connecting-ip": "203.0.113.9" })), true);
    assert.equal(forwardedFromElsewhere(headerBag({ forwarded: "for=127.0.0.1" })), true);
  });
});

describe("WhatsApp switch override note", () => {
  /** The note on a deployment that can start sessions. */
  const note = (input: { envValue: string | undefined; visionConfigured: boolean }) =>
    whatsappSwitchOverrideNote({ ...input, sessionsConfigured: true }) ?? "";

  it("is silent while the stored switch decides", () => {
    assert.equal(whatsappSwitchOverrideNote({ envValue: undefined, visionConfigured: true, sessionsConfigured: true }), null);
    assert.equal(whatsappSwitchOverrideNote({ envValue: "maybe", visionConfigured: true, sessionsConfigured: true }), null);
  });

  it("names the environment variable that forces the channel on or off", () => {
    assert.match(note({ envValue: "on", visionConfigured: true }), /^Forced on by IDENTITI_WHATSAPP_SIGNIN/);
    assert.match(note({ envValue: " OFF ", visionConfigured: true }), /^Forced off by IDENTITI_WHATSAPP_SIGNIN/);
    assert.match(note({ envValue: "0", visionConfigured: false }), /^Forced off/);
  });

  it("says when Tatva Vision being off keeps codes from going out", () => {
    assert.match(note({ envValue: undefined, visionConfigured: false }), /^Tatva Vision is switched off/);
    assert.match(note({ envValue: "on", visionConfigured: false }), /no WhatsApp codes are sent/);
  });

  it("says first, whatever the variable or Tatva Vision says, that no session can start and how to fix it", () => {
    for (const envValue of [undefined, "on", "off"]) {
      for (const visionConfigured of [true, false]) {
        const text = whatsappSwitchOverrideNote({ envValue, visionConfigured, sessionsConfigured: false }) ?? "";
        assert.match(text, /^Sign-in is paused on this deployment, whatever this switch says: SUPABASE_SERVICE_ROLE_KEY is missing/);
        assert.match(text, /belongs to another Supabase project, or is not the project's legacy service_role JWT/);
        assert.match(text, /\(an sb_secret_ key or the anon public key is refused\)/);
        assert.match(text, /Add the project's legacy service_role key in the hosting environment and redeploy\./);
        assert.doesNotMatch(text, /keep going out/);
      }
    }
  });

  it("reads the session state of this server", async () => {
    for (const key of ["sb_secret_fake_0000000000000000000000", fakeKey(PROJECT, "anon")]) {
      await withEnv({ ...SESSIONS_OK, SUPABASE_SERVICE_ROLE_KEY: key }, () => {
        assert.match(whatsappSwitchOverride({ IDENTITI_WHATSAPP_SIGNIN: "on" }) ?? "", /^Sign-in is paused on this deployment/);
      });
    }
    await withEnv({ ...SESSIONS_OK, TATVA_VISION_OTP_ENABLED: undefined }, () => {
      assert.match(whatsappSwitchOverride({ IDENTITI_WHATSAPP_SIGNIN: "on" }) ?? "", /^Forced on by IDENTITI_WHATSAPP_SIGNIN/);
      assert.equal(whatsappSwitchOverride({}), null);
    });
  });
});
