import type { FeatureDef } from "@/lib/features/types";

/** Operator-switchable features for this area. Keys are stable: renaming one resets its switch. */
export const SETTINGS_FEATURES: readonly FeatureDef[] = [
  {
    // On by default: sign-in goes through the TatvaOps stack this deployment belongs to. Pause it with
    // this switch when WhatsApp delivery is unreliable; IDENTITI_WHATSAPP_SIGNIN=off|on overrides it.
    // See docs/whatsapp-sign-in.md.
    key: "settings-signin-whatsapp",
    area: "settings",
    label: "WhatsApp sign-in codes",
    description:
      "Send mobile sign-in codes over WhatsApp through Tatva Vision. Off: WhatsApp is not used and mobile sign-in is paused, except on a developer's own machine that opts in to on-screen codes (IDENTITI_LOCAL_OTP=on).",
    surface: "/auth/sign-in",
    defaultEnabled: true,
    sensitive: "This changes how everyone signs in with a mobile number, on every page that asks them to sign in.",
  },
  {
    key: "settings-identity-header",
    area: "settings",
    label: "Settings identity header",
    description: "Cover, real avatar, name, handle and public link with copy and view actions at the top of Settings.",
    surface: "/settings",
  },
  {
    key: "settings-section-rail",
    area: "settings",
    label: "Settings section rail",
    description: "Left rail with scroll-spy on desktop and sticky section chips on mobile for jumping between settings.",
    surface: "/settings",
  },
  {
    key: "settings-handle-live-check",
    area: "settings",
    label: "Live handle check",
    description: "Handle field with live format checks, reserved-word warnings and a preview of the new public link.",
    surface: "/settings#profile",
  },
  {
    key: "settings-unsaved-guard",
    area: "settings",
    label: "Unsaved changes guard",
    description: "Sticky bar to save or discard edited settings (Ctrl/Cmd+S) and a warning before leaving the page.",
    surface: "/settings#privacy",
  },
  {
    key: "settings-onboarding-live-preview",
    area: "settings",
    label: "Onboarding live preview",
    description: "Passport preview card with the real photo and a completeness checklist that updates while onboarding.",
    surface: "/onboarding",
  },
  {
    key: "settings-onboarding-draft-autosave",
    area: "settings",
    label: "Onboarding draft autosave",
    description: "Onboarding answers saved on this device, with a resume or discard prompt when the person returns.",
    surface: "/onboarding",
  },
  {
    key: "settings-signin-otp-boxes",
    area: "settings",
    label: "Six-box sign-in code",
    description: "WhatsApp code entry as six boxes with paste, one-time-code autofill, auto-advance and auto-verify.",
    surface: "/auth/sign-in",
  },
  {
    key: "settings-installable-app",
    area: "settings",
    label: "Installable app and offline fallback",
    description:
      "App manifest with IDENTITI icons and shortcuts, app icons in the browser tab and on the iPhone Home Screen, a service worker that shows the saved passport card when a page cannot load (it never stores signed-in pages), and a one-time Install IDENTITI offer (the install prompt on Android and desktop, Add to Home Screen steps on iPhone) after a member saves their card or returns on a second day. Off: the previous manifest and page head, no install offer, and installed service workers remove themselves.",
    surface: "/passport",
  },
  {
    key: "settings-where-you-work",
    area: "settings",
    label: "Where you work in Settings",
    description:
      "Settings lists every team you are on: show or hide yourself on each team page, add your role there to your passport (self declared), open Team & invites for teams you run, and leave a team. Works without the crew migration. Off: the previous Organisation list.",
    surface: "/settings",
  },
  {
    key: "settings-handle-nudge",
    area: "settings",
    label: "Choose your public link callout",
    description:
      "Members who kept the generated u-… handle see a slim callout above their own pages (not the inbox, settings or passport editor) that leads to the handle field in Settings. Dismissing it hides it for 30 days on that device. Needs Member navigation. Off: no callout.",
    surface: "/feed",
  },
];
