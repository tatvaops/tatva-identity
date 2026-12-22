import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  chooseSignInChannel,
  forwardedFromElsewhere,
  localCodePhoneAllowed,
  localCodePhones,
  localCodesOptedIn,
  whatsappSwitchOverrideNote,
} from "@/lib/auth/whatsapp-switch";

const localDev = { whatsappSwitch: false, visionConfigured: true, nodeEnv: "development", localOptIn: true, forwarded: false };

function headerBag(values: Record<string, string>) {
  const lower = Object.fromEntries(Object.entries(values).map(([key, value]) => [key.toLowerCase(), value]));
  return { get: (name: string) => lower[name.toLowerCase()] ?? null };
}

describe("sign-in channel", () => {
  it("uses WhatsApp only when the switch is on and Tatva Vision is configured", () => {
    assert.equal(chooseSignInChannel({ whatsappSwitch: true, visionConfigured: true, host: "identiti.example", nodeEnv: "production" }), "whatsapp");
    assert.equal(chooseSignInChannel({ whatsappSwitch: true, visionConfigured: false, host: "identiti.example", nodeEnv: "production" }), "off");
  });

  it("shows on-screen codes only on an opted-in local development server", () => {
    assert.equal(chooseSignInChannel({ ...localDev, host: "localhost:3100" }), "local");
    assert.equal(chooseSignInChannel({ ...localDev, host: "127.0.0.1:3000" }), "local");
  });

  it("never offers on-screen codes without the explicit opt-in, whatever the Host header says", () => {
    assert.equal(chooseSignInChannel({ ...localDev, localOptIn: false, host: "localhost:3100" }), "off");
    assert.equal(chooseSignInChannel({ whatsappSwitch: false, visionConfigured: true, host: "localhost:3100", nodeEnv: "development" }), "off");
  });

  it("refuses on-screen codes when a proxy reports a visitor elsewhere", () => {
    assert.equal(chooseSignInChannel({ ...localDev, forwarded: true, host: "localhost:3100" }), "off");
  });

  it("pauses mobile sign-in elsewhere while WhatsApp is off", () => {
    assert.equal(chooseSignInChannel({ ...localDev, host: "localhost:3000", nodeEnv: "production" }), "off");
    assert.equal(chooseSignInChannel({ ...localDev, host: "identiti.example" }), "off");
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
  it("is silent while the stored switch decides", () => {
    assert.equal(whatsappSwitchOverrideNote({ envValue: undefined, visionConfigured: true }), null);
    assert.equal(whatsappSwitchOverrideNote({ envValue: "maybe", visionConfigured: true }), null);
  });

  it("names the environment variable that forces the channel on or off", () => {
    assert.match(whatsappSwitchOverrideNote({ envValue: "on", visionConfigured: true }) ?? "", /^Forced on by IDENTITI_WHATSAPP_SIGNIN/);
    assert.match(whatsappSwitchOverrideNote({ envValue: " OFF ", visionConfigured: true }) ?? "", /^Forced off by IDENTITI_WHATSAPP_SIGNIN/);
    assert.match(whatsappSwitchOverrideNote({ envValue: "0", visionConfigured: false }) ?? "", /^Forced off/);
  });

  it("says when Tatva Vision being off keeps codes from going out", () => {
    assert.match(whatsappSwitchOverrideNote({ envValue: undefined, visionConfigured: false }) ?? "", /^Tatva Vision is switched off/);
    assert.match(whatsappSwitchOverrideNote({ envValue: "on", visionConfigured: false }) ?? "", /no WhatsApp codes are sent/);
  });
});
