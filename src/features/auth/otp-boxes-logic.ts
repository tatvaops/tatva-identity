/**
 * Pure slot logic for the six-box WhatsApp code input. A code is held as a
 * 6-character string where a space marks an empty box, so clearing box 3 does
 * not shift the digits after it. No React imports.
 */
export const OTP_LENGTH = 6;

export function toSlots(value: string): string[] {
  const padded = value.padEnd(OTP_LENGTH, " ").slice(0, OTP_LENGTH);
  return padded.split("").map((char) => (/\d/.test(char) ? char : " "));
}

export function fromSlots(slots: string[]): string {
  return slots.join("").replace(/\s+$/, "");
}

export function isCompleteOtp(value: string) {
  return /^\d{6}$/.test(value);
}

/**
 * Apply what landed in box `index`: one typed digit, or a pasted / autofilled
 * run. A full 6-digit code anywhere in the text replaces every box.
 * Returns the new value and the box that should take focus.
 */
export function applyOtpInput(value: string, index: number, input: string): { value: string; focus: number } {
  const compact = input.replace(/\s/g, "");
  const full = /(\d{6})/.exec(compact);
  if (full?.[1]) return { value: full[1], focus: OTP_LENGTH - 1 };
  const digits = compact.replace(/\D/g, "");
  if (!digits) return { value, focus: index };
  const slots = toSlots(value);
  let cursor = Math.max(0, Math.min(OTP_LENGTH - 1, index));
  for (const digit of digits) {
    if (cursor >= OTP_LENGTH) break;
    slots[cursor] = digit;
    cursor += 1;
  }
  return { value: fromSlots(slots), focus: Math.min(OTP_LENGTH - 1, cursor) };
}

/**
 * Resolve a change event in box `index`. `raw` is the input's new value and
 * `data` the text the browser reports as just inserted (InputEvent.data).
 * A full code in the raw value (one-time-code autofill, keyboard suggestion)
 * wins before anything is stripped; an emptied box clears like Backspace, for
 * keyboards that send no Backspace keydown; otherwise one keystroke replaces
 * the digit already in the box.
 */
export function applyOtpChange(
  value: string,
  index: number,
  raw: string,
  data?: string | null,
): { value: string; focus: number } {
  const compact = raw.replace(/\s/g, "");
  if (/\d{6}/.test(compact)) return applyOtpInput(value, index, compact);
  const existing = (toSlots(value)[index] ?? " ").trim();
  if (raw === "") return existing ? backspaceOtp(value, index) : { value, focus: index };
  if (data && /^\d$/.test(data)) return applyOtpInput(value, index, data);
  const typed = existing ? raw.replace(existing, "") || raw : raw;
  return applyOtpInput(value, index, typed);
}

/** Backspace in box `index`: clear it, or step back and clear the previous box when it is already empty. */
export function backspaceOtp(value: string, index: number): { value: string; focus: number } {
  const slots = toSlots(value);
  if (slots[index] && slots[index] !== " ") {
    slots[index] = " ";
    return { value: fromSlots(slots), focus: index };
  }
  const previous = Math.max(0, index - 1);
  slots[previous] = " ";
  return { value: fromSlots(slots), focus: previous };
}
