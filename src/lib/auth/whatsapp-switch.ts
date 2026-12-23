import { isFeatureEnabled } from "@/lib/features/flags";
import { mayRevealDevOtp } from "@/lib/auth/local-otp";
import { normalizeIndianMobile } from "@/lib/auth/phone";
import { visionOtpEnabled } from "@/lib/auth/tatva-vision";
import { logEvent } from "@/lib/observability/log";
import { serviceRoleKeyStatus, sessionsConfigured, supabaseConfigured } from "@/lib/supabase/env";

/**
 * WhatsApp sign-in is on by default (see docs/whatsapp-sign-in.md). To pause
 * it, or turn it back on, use any one of:
 *   1. /admin/features → "WhatsApp sign-in codes" → off (or on)
 *   2. IDENTITI_WHATSAPP_SIGNIN=off in the environment (wins over the switch; "on" forces it on)
 *   3. select public.console_set_feature_flags(array['settings-signin-whatsapp'], false, null, '{"scope":"sql"}'::jsonb);
 *      (true to turn it back on; writes the switch and its audit row together)
 * Tatva Vision must also be configured (TATVA_VISION_OTP_ENABLED not "false").
 *
 * Sign-in also pauses itself, whatever the switch or IDENTITI_WHATSAPP_SIGNIN
 * says, on a deployment that cannot start sessions (sessionsConfigured() in
 * lib/supabase/env.ts: no usable SUPABASE_SERVICE_ROLE_KEY), so nobody is sent a
 * code they cannot sign in with. It comes back by itself once the key is usable.
 *
 * While it is off, a developer can still sign in on their own machine with
 * on-screen codes, but only after opting in explicitly (IDENTITI_LOCAL_OTP=on)
 * on a development server bound to loopback, and only for the numbers listed
 * in IDENTITI_LOCAL_OTP_PHONES. Everywhere else mobile sign-in is paused.
 */
export const WHATSAPP_SIGNIN_FLAG = "settings-signin-whatsapp";

export type SignInChannel = "whatsapp" | "local" | "off";

/**
 * Why sign-in is paused. "not_configured": this deployment cannot start sessions
 * (sessionsConfigured), whatever the switch or IDENTITI_WHATSAPP_SIGNIN says.
 * "switched_off": the channel is off for any other reason (the switch,
 * IDENTITI_WHATSAPP_SIGNIN=off, Tatva Vision off, no on-screen codes here).
 */
export type SignInPauseReason = "switched_off" | "not_configured";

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
 * right now, for the operator console: sessions that cannot start on this
 * deployment (which comes first), an environment override or a missing Tatva
 * Vision configuration. Null when the switch is in charge.
 */
export function whatsappSwitchOverrideNote(input: {
  envValue: string | undefined;
  visionConfigured: boolean;
  /** sessionsConfigured() in lib/supabase/env.ts. */
  sessionsConfigured: boolean;
}): string | null {
  if (!input.sessionsConfigured) {
    return "Sign-in is paused on this deployment, whatever this switch says: SUPABASE_SERVICE_ROLE_KEY is missing, belongs to another Supabase project, or is not the project's legacy service_role JWT (an sb_secret_ key or the anon public key is refused), so no session can start and no WhatsApp codes are sent. Add the project's legacy service_role key in the hosting environment and redeploy. sessionKey in /api/health says which of these it is.";
  }
  const forced = envSwitch(input.envValue);
  if (forced === false) {
    return "Forced off by IDENTITI_WHATSAPP_SIGNIN on this deployment: no WhatsApp codes are sent and this switch has no effect until the variable is removed.";
  }
  if (forced === true) {
    return input.visionConfigured
      ? "Forced on by IDENTITI_WHATSAPP_SIGNIN on this deployment: WhatsApp codes keep going out and this switch has no effect until the variable is removed."
      : "IDENTITI_WHATSAPP_SIGNIN forces this on, but Tatva Vision is switched off on this deployment, so no WhatsApp codes are sent. This switch has no effect until the variable is removed.";
  }
  return input.visionConfigured
    ? null
    : "Tatva Vision is switched off on this deployment, so no WhatsApp codes are sent, whatever this switch says.";
}

/** The override note for this server's environment. */
export function whatsappSwitchOverride(env: Env = process.env): string | null {
  return whatsappSwitchOverrideNote({
    envValue: env.IDENTITI_WHATSAPP_SIGNIN,
    visionConfigured: visionOtpEnabled(),
    sessionsConfigured: sessionsConfigured(),
  });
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
  /** This deployment can start sessions (sessionsConfigured). Without it no channel is offered. */
  sessionsConfigured: boolean;
  whatsappSwitch: boolean;
  visionConfigured: boolean;
  host: string | null | undefined;
  nodeEnv?: string;
  /** IDENTITI_LOCAL_OTP=on on this server. */
  localOptIn?: boolean;
  /** A proxy or tunnel reports the visitor somewhere else. */
  forwarded?: boolean;
}): SignInChannel {
  // A code nobody could sign in with is never sent or shown, whatever the switch or IDENTITI_WHATSAPP_SIGNIN says.
  if (!input.sessionsConfigured) return "off";
  if (input.whatsappSwitch && input.visionConfigured) return "whatsapp";
  // The site's own codes are only usable where they can be shown: a developer's
  // own, opted-in development server, reached from the same machine.
  if (!input.localOptIn || input.forwarded) return "off";
  return mayRevealDevOtp(input.host, input.nodeEnv) ? "local" : "off";
}

/** How often one server instance reports that sign-in paused itself: enough to alert on, not once per page view. */
const NOT_CONFIGURED_REPORT_INTERVAL_MS = 10 * 60_000;
let notConfiguredReportedAt: number | null = null;

/**
 * Logs an error that this deployment cannot start sessions, so sign-in is paused,
 * at most once every 10 minutes per server instance. A sign-in page that loads
 * paused never calls the OTP routes, so without this nothing in the logs would say
 * that members cannot sign in. Same event as createWhatsAppSession's refusal; the
 * fields name the case, never a key. True when it logged. A clock that jumps by
 * more than the interval, either way, starts a new window.
 */
export function reportSessionsNotConfigured(now: number = Date.now()): boolean {
  if (notConfiguredReportedAt !== null && Math.abs(now - notConfiguredReportedAt) < NOT_CONFIGURED_REPORT_INTERVAL_MS) {
    return false;
  }
  notConfiguredReportedAt = now;
  logEvent("error", "auth.session_not_configured", {
    sign_in: "paused",
    service_role_key_status: serviceRoleKeyStatus(),
    supabase_configured: supabaseConfigured(),
  });
  return true;
}

export async function signInChannel(host: string | null | undefined, headers?: HeaderBag | null): Promise<SignInChannel> {
  const configured = sessionsConfigured();
  if (!configured) reportSessionsNotConfigured();
  return chooseSignInChannel({
    sessionsConfigured: configured,
    // Not read while no session can start: the channel is off whatever the switch says.
    whatsappSwitch: configured && (await whatsappSignInEnabled()),
    visionConfigured: visionOtpEnabled(),
    host,
    nodeEnv: process.env.NODE_ENV,
    localOptIn: localCodesOptedIn(),
    forwarded: forwardedFromElsewhere(headers),
  });
}

/**
 * Why sign-in is paused for a request on `channel`, so the sign-in page can pick
 * its copy; null while a channel is open. Sessions that cannot start come first,
 * whatever the channel says. Pure given `configured` (by default this deployment's
 * sessionsConfigured()). The OTP routes ask sessionsConfigured() itself, before
 * their rate limits, so they never need a channel for "not_configured".
 */
export function signInPauseReason(channel: SignInChannel, configured: boolean = sessionsConfigured()): SignInPauseReason | null {
  if (!configured) return "not_configured";
  return channel === "off" ? "switched_off" : null;
}
