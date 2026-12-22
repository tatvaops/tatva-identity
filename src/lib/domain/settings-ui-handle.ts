/**
 * Live handle checks for the settings and onboarding handle fields. Format and
 * reserved-word checks only: whether a handle is free is decided by the server
 * when it is saved, so nothing here claims availability.
 */
import { handleIsGenerated, handleIsReserved, isValidHandle, normalizeHandle } from "@/lib/domain/onboarding";

export const HANDLE_MIN = 3;
export const HANDLE_MAX = 64;

export type HandleTone = "neutral" | "error" | "ok";

export type HandleAssessment = {
  /** The handle that would be saved. */
  handle: string;
  tone: HandleTone;
  message: string;
  canSave: boolean;
};

/**
 * Clean keystrokes without fighting the person typing: lowercase, drop a
 * leading @, turn spaces and symbols into single hyphens, keep a trailing
 * hyphen so "ananya-" can become "ananya-rao". normalizeHandle runs on save.
 */
export function sanitizeHandleInput(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/^\s*@/, "")
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-/, "")
    .slice(0, HANDLE_MAX);
}

export function assessHandle(raw: string, current: string): HandleAssessment {
  const typed = sanitizeHandleInput(raw);
  const handle = normalizeHandle(typed);
  if (!typed) {
    return { handle, tone: "error", message: "Enter a handle for your public link.", canSave: false };
  }
  if (handle === current && typed === current) {
    return { handle, tone: "neutral", message: "This is your current handle.", canSave: false };
  }
  if (typed.endsWith("-")) {
    return { handle, tone: "error", message: "End with a letter or number.", canSave: false };
  }
  if (handle.length < HANDLE_MIN) {
    const more = HANDLE_MIN - handle.length;
    return {
      handle,
      tone: "error",
      message: `Too short. Add ${more} more character${more === 1 ? "" : "s"}.`,
      canSave: false,
    };
  }
  if (handleIsGenerated(handle)) {
    return { handle, tone: "error", message: "Handles starting with “u-” are kept for new accounts.", canSave: false };
  }
  if (handleIsReserved(handle)) {
    return { handle, tone: "error", message: `“${handle}” is a reserved IDENTITI address. Try another.`, canSave: false };
  }
  if (!isValidHandle(handle)) {
    return { handle, tone: "error", message: "Use letters, numbers or hyphens only.", canSave: false };
  }
  return {
    handle,
    tone: "ok",
    message: "Format looks good. We confirm it is free when you save.",
    canSave: true,
  };
}
