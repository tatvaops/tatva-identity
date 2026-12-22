import { isFeatureEnabled } from "@/lib/features/flags";
import { mayRevealDevOtp } from "@/lib/auth/local-otp";
import { normalizeIndianMobile } from "@/lib/auth/phone";
import { visionOtpEnabled } from "@/lib/auth/tatva-vision";

/**
 * WhatsApp sign-in is on by default (see docs/whatsapp-sign-in.md). To pause
 * it, or turn it back on, use any one of:
 *   1. /admin/features → "WhatsApp sign-in codes" → off (or on)
 *   2. IDENTITI_WHATSAPP_SIGNIN=off in the environment (wins over the switch; "on" forces it on)
 *   3. select public.console_set_feature_flags(array['settings-signin-whatsapp'], false, null, '{"scope":"sql"}'::jsonb);
 *      (true to turn it back on; writes the switch and its audit row together)
 * Tatva Vision must also be configured (TATVA_VISION_OTP_ENABLED not "false").
 *
 * While it is off, a developer can still sign in on their own machine with
 * on-screen codes, but only after opting in explicitly (IDENTITI_LOCAL_OTP=on)
 * on a development server bound to loopback, and only for the numbers listed
 * in IDENTITI_LOCAL_OTP_PHONES. Everywhere else mobile sign-in is paused.
 */
export const WHATSAPP_SIGNIN_FLAG = "settings-signin-whatsapp";

export type SignInChannel = "whatsapp" | "local" | "off";

type Env = Record<string, string | undefined>;
type HeaderBag = { get(name: string): string | null };

function envSwitch(raw: string | undefined): boolean | null {
  const value = raw?.trim().toLowerCase();
  if (value === "on" || value === "true" || value === "1") return true;
  if (value === "off" || value === "false" || value === "0") return false;
  return null;
}

export async function whatsappSignInEnabled(env: Env = process.env): Promise<boolean> {
  const forced = envSwitch(env.IDENTITI_WHATSAPP_SIGNIN);
  if (forced !== null) return forced;
  return isFeatureEnabled(WHATSAPP_SIGNIN_FLAG);
}

/**
 * Why the stored "WhatsApp sign-in codes" switch is not what decides delivery
 * right now, for the operator console: an environment override or a missing
 * Tatva Vision configuration. Null when the switch is in charge.
 */
export function whatsappSwitchOverrideNote(input: { envValue: string | undefined; visionConfigured: boolean }): string | null {
  const forced = envSwitch(input.envValue);
  if (forced === false) {
    return "Forced off by IDENTITI_WHATSAPP_SIGNIN on this deployment: no WhatsApp codes are sent and this switch has no effect until the variable is removed.";
  }
  if (forced === true) {
    return input.visionConfigured
      ? "Forced on by IDENTITI_WHATSAPP_SIGNIN on this deployment: WhatsApp codes keep going out and this switch has no effect until the variable is removed."
      : "IDENTITI_WHATSAPP_SIGNIN forces this on, but Tatva Vision is switched off (TATVA_VISION_OTP_ENABLED=false), so no WhatsApp codes are sent. This switch has no effect until the variable is removed.";
  }
  return input.visionConfigured
    ? null
    : "Tatva Vision is switched off on this deployment (TATVA_VISION_OTP_ENABLED=false): no WhatsApp codes are sent, whatever this switch says.";
}

/** The override note for this server's environment. */
export function whatsappSwitchOverride(env: Env = process.env): string | null {
  return whatsappSwitchOverrideNote({ envValue: env.IDENTITI_WHATSAPP_SIGNIN, visionConfigured: visionOtpEnabled() });
}

/**
 * On-screen codes need an explicit, server-side opt-in: IDENTITI_LOCAL_OTP=on in
 * the developer's own .env.local, never on a deployed site. The Host header
 * cannot be the guard on its own: anyone who can reach a development server can
 * send "Host: localhost". Run that server bound to loopback
 * (next dev -H 127.0.0.1) so nobody else can reach it.
 */
export function localCodesOptedIn(env: Env = process.env): boolean {
  return envSwitch(env.IDENTITI_LOCAL_OTP) === true;
}

/** The valid mobile numbers in IDENTITI_LOCAL_OTP_PHONES (comma or semicolon separated). */
export function localCodePhones(env: Env = process.env): string[] {
  const raw = env.IDENTITI_LOCAL_OTP_PHONES?.trim();
  if (!raw) return [];
  return raw
    .split(/[,;]+/)
    .map((entry) => normalizeIndianMobile(entry))
    .filter((entry): entry is string => entry !== null);
}

/**
 * Required IDENTITI_LOCAL_OTP_PHONES: the only mobile numbers that may sign in
 * with on-screen codes. Fails closed: with the list unset or empty no number
 * may, so a development server that turns out to be reachable from elsewhere
 * (the Host and forwarded headers are the caller's to set) still cannot hand a
 * session for an arbitrary account, such as an operator's, to anyone.
 */
export function localCodePhoneAllowed(digits: string, env: Env = process.env): boolean {
  return localCodePhones(env).includes(digits);
}

const LOOPBACK_ADDRESS = /^(?:127(?:\.\d{1,3}){3}|::1|0:0:0:0:0:0:0:1|::ffff:127(?:\.\d{1,3}){3}|localhost)$/i;

function bareAddress(entry: string): string {
  const value = entry.trim().replace(/^"|"$/g, "");
  if (value.startsWith("[")) {
    const end = value.indexOf("]");
    return end > 0 ? value.slice(1, end) : value.slice(1);
  }
  // An IPv4 address or host name with a port; a bare IPv6 address has several colons and no port.
  if ((value.match(/:/g) ?? []).length === 1) return value.slice(0, value.indexOf(":"));
  return value;
}

function anyRemote(raw: string | null): boolean {
  if (!raw) return false;
  return raw.split(",").some((entry) => !LOOPBACK_ADDRESS.test(bareAddress(entry)));
}

/**
 * True when a tunnel or proxy reports a visitor somewhere other than this
 * machine. Next fills x-forwarded-for from the socket when a client sends none,
 * so a plain request from another device is caught here too. A client can
 * forge these headers, which is why the opt-in, the loopback bind and the
 * required phone list (localCodePhoneAllowed) are the real guards and this is
 * only a second one.
 */
export function forwardedFromElsewhere(headers: HeaderBag | null | undefined): boolean {
  if (!headers) return false;
  if (headers.get("forwarded")) return true;
  for (const name of ["x-forwarded-for", "x-real-ip", "cf-connecting-ip", "true-client-ip", "fly-client-ip"]) {
    if (anyRemote(headers.get(name))) return true;
  }
  return anyRemote(headers.get("x-forwarded-host"));
}

/** Pure: which channel delivers sign-in codes for this request. */
export function chooseSignInChannel(input: {
  whatsappSwitch: boolean;
  visionConfigured: boolean;
  host: string | null | undefined;
  nodeEnv?: string;
  /** IDENTITI_LOCAL_OTP=on on this server. */
  localOptIn?: boolean;
  /** A proxy or tunnel reports the visitor somewhere else. */
  forwarded?: boolean;
}): SignInChannel {
  if (input.whatsappSwitch && input.visionConfigured) return "whatsapp";
  // The site's own codes are only usable where they can be shown: a developer's
  // own, opted-in development server, reached from the same machine.
  if (!input.localOptIn || input.forwarded) return "off";
  return mayRevealDevOtp(input.host, input.nodeEnv) ? "local" : "off";
}

export async function signInChannel(host: string | null | undefined, headers?: HeaderBag | null): Promise<SignInChannel> {
  return chooseSignInChannel({
    whatsappSwitch: await whatsappSignInEnabled(),
    visionConfigured: visionOtpEnabled(),
    host,
    nodeEnv: process.env.NODE_ENV,
    localOptIn: localCodesOptedIn(),
    forwarded: forwardedFromElsewhere(headers),
  });
}
