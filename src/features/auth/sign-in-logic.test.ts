import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  SIGN_IN_NOT_CONFIGURED_CODE,
  SIGN_IN_PAUSED_CODE,
  extractOtp,
  formatIndianMobile,
  normalisePhoneInput,
  pausedPanel,
  responsePauseReason,
  sendOtpErrorKey,
  signInReason,
  toIndianMobile,
  verifyOtpErrorKey,
} from "@/features/auth/sign-in-logic";
import { getDictionary } from "@/lib/i18n";

describe("normalisePhoneInput", () => {
  it("strips +91, 91, 0091 and 0 prefixes, spaces and punctuation", () => {
    for (const raw of [
      "9876543210",
      "+91 98765 43210",
      "+91-98765-43210",
      "919876543210",
      "0091 98765 43210",
      "098765 43210",
      " (+91) 98765.43210 ",
    ]) {
      assert.equal(normalisePhoneInput(raw), "9876543210", raw);
    }
  });

  it("never truncates: unknown or partial input is kept as digits", () => {
    assert.equal(normalisePhoneInput("98765"), "98765");
    assert.equal(normalisePhoneInput("+91 98765"), "9198765");
    assert.equal(normalisePhoneInput("98765432101"), "98765432101");
    assert.equal(normalisePhoneInput("1234567890123"), "1234567890123");
  });

  it("does not strip a 91 that is part of a valid 10-digit number", () => {
    assert.equal(normalisePhoneInput("9198765432"), "9198765432");
  });

  it("returns an empty string for no digits", () => {
    assert.equal(normalisePhoneInput("abc"), "");
  });
});

describe("toIndianMobile", () => {
  it("accepts valid mobiles in any common format", () => {
    assert.equal(toIndianMobile("+91 98765 43210"), "9876543210");
    assert.equal(toIndianMobile("0091 6000000000"), "6000000000");
  });

  it("rejects non-mobile or incomplete numbers", () => {
    assert.equal(toIndianMobile("5876543210"), null);
    assert.equal(toIndianMobile("98765"), null);
    assert.equal(toIndianMobile("98765432101"), null);
    assert.equal(toIndianMobile(""), null);
  });
});

describe("formatIndianMobile", () => {
  it("groups as +91 XXXXX XXXXX", () => {
    assert.equal(formatIndianMobile("9876543210"), "+91 98765 43210");
  });
});

describe("extractOtp", () => {
  it("pulls a 6-digit code out of pasted text", () => {
    assert.equal(extractOtp("123 456"), "123456");
    assert.equal(extractOtp("Your IDENTITI code is 654321."), "654321");
    assert.equal(extractOtp("12a3"), "123");
    assert.equal(extractOtp("1234567"), "123456");
  });
});

describe("OTP error keys", () => {
  it("maps send-otp statuses", () => {
    assert.equal(sendOtpErrorKey(400), "invalidPhone");
    assert.equal(sendOtpErrorKey(429), "tooManyCodes");
    assert.equal(sendOtpErrorKey(500), "providerUnavailable");
    assert.equal(sendOtpErrorKey(503), "providerUnavailable");
    assert.equal(sendOtpErrorKey(503, "signin_paused"), "paused");
    assert.equal(sendOtpErrorKey(500, "signin_paused"), "providerUnavailable");
    assert.equal(sendOtpErrorKey(403, "local_phone_not_listed"), "localPhoneNotListed");
    assert.equal(sendOtpErrorKey(403), "providerUnavailable");
  });

  it("maps verify-otp statuses", () => {
    assert.equal(verifyOtpErrorKey(400), "invalidCode");
    assert.equal(verifyOtpErrorKey(401), "wrongOrExpired");
    assert.equal(verifyOtpErrorKey(403, "local_phone_not_listed"), "localPhoneNotListed");
    assert.equal(verifyOtpErrorKey(403), "wrongOrExpired");
    assert.equal(verifyOtpErrorKey(409), "identityConflict");
    assert.equal(verifyOtpErrorKey(429), "tooManyAttempts");
    assert.equal(verifyOtpErrorKey(500), "verifyFailed");
    assert.equal(verifyOtpErrorKey(503), "verifyFailed");
    assert.equal(verifyOtpErrorKey(503, "signin_paused"), "paused");
  });
});

describe("responsePauseReason", () => {
  it("tells the two paused answers apart, so the form shows the right panel", () => {
    assert.equal(SIGN_IN_PAUSED_CODE, "signin_paused");
    assert.equal(SIGN_IN_NOT_CONFIGURED_CODE, "SIGN_IN_NOT_CONFIGURED");
    assert.equal(responsePauseReason(503, "signin_paused"), "switched_off");
    assert.equal(responsePauseReason(503, "SIGN_IN_NOT_CONFIGURED"), "not_configured");
  });

  it("is null for every other answer", () => {
    assert.equal(responsePauseReason(503), null);
    assert.equal(responsePauseReason(503, "OTP_RATE_LIMITED"), null);
    assert.equal(responsePauseReason(500, "SIGN_IN_NOT_CONFIGURED"), null);
    assert.equal(responsePauseReason(429, "signin_paused"), null);
    assert.equal(responsePauseReason(200, null), null);
  });
});

describe("pausedPanel", () => {
  const copy = getDictionary("en").signIn;
  const notConfigured = { title: copy.notConfigured.title, body: copy.notConfigured.body };
  const pageReasons = [null, undefined, "switched_off", "not_configured"] as const;

  it("offers the form while the channel is open and no route has said it is paused", () => {
    for (const channel of ["whatsapp", "local"] as const) {
      for (const pauseReason of pageReasons) {
        assert.equal(pausedPanel({ pausedNow: null, channel, pauseReason, copy }), null, `${channel} ${pauseReason}`);
      }
    }
  });

  it("on page load, gives a site that cannot start sessions its own title and body, and any other pause the paused copy", () => {
    assert.deepEqual(pausedPanel({ pausedNow: null, channel: "off", pauseReason: "not_configured", copy }), notConfigured);
    for (const pauseReason of [null, undefined, "switched_off"] as const) {
      assert.deepEqual(
        pausedPanel({ pausedNow: null, channel: "off", pauseReason, copy }),
        { title: copy.paused.title, body: copy.paused.body },
        String(pauseReason),
      );
    }
  });

  it("after a route answers paused mid-session, shows that answer's panel whatever the page loaded with", () => {
    for (const channel of ["whatsapp", "local", "off"] as const) {
      for (const pauseReason of pageReasons) {
        const label = `${channel} ${pauseReason}`;
        assert.deepEqual(pausedPanel({ pausedNow: "not_configured", channel, pauseReason, copy }), notConfigured, label);
        assert.deepEqual(
          pausedPanel({ pausedNow: "switched_off", channel, pauseReason, copy }),
          { title: copy.paused.title, body: copy.errors.paused },
          label,
        );
      }
    }
  });
});

describe("signInReason", () => {
  it("names the private page the person asked for", () => {
    assert.equal(signInReason("/notifications"), "notifications");
    assert.equal(signInReason("/applications?status=open"), "applications");
    assert.equal(signInReason("/messages/abc"), "messages");
    assert.equal(signInReason("/saved#jobs"), "saved");
  });

  it("stays silent for every other return path", () => {
    assert.equal(signInReason("/feed"), null);
    assert.equal(signInReason("/jobs/123/applications"), null);
    assert.equal(signInReason("/notifications-archive"), null);
    assert.equal(signInReason(null), null);
    assert.equal(signInReason(""), null);
  });
});
