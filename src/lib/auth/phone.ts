const INDIAN_MOBILE = /^[6-9]\d{9}$/;

export function digitsOnly(value: string) {
  return value.replace(/\D/g, "");
}

/**
 * India-only mobile. Drawn2 steps:
 * 1. keep digits
 * 2. if it starts with 91 and is at least 12 digits, keep the last 10
 * 3. if it starts with 0, strip the leading zeros
 * 4. the result must be a 10-digit mobile starting 6–9
 *
 * A leading 00 is stripped first so 0091… still reaches step 2.
 */
export function normalizeIndianMobile(raw: string) {
  let digits = digitsOnly(raw);
  if (digits.startsWith("00")) digits = digits.replace(/^0+/, "");
  if (digits.startsWith("91") && digits.length >= 12) digits = digits.slice(-10);
  else if (digits.startsWith("0")) digits = digits.replace(/^0+/, "");
  if (digits.startsWith("91") && digits.length >= 12) digits = digits.slice(-10);
  if (!INDIAN_MOBILE.test(digits)) return null;
  return digits;
}

export function e164India(digits: string) {
  return `+91${digits}`;
}

export function phoneIdentityKey(digits: string) {
  return `phone:${e164India(digits)}`;
}

export function phoneLoginEmail(digits: string) {
  return `phone_91${digits}@tatvaops.local`;
}

export function phoneUsername(digits: string) {
  return `u91${digits}`;
}
