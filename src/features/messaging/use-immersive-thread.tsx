"use client";

/**
 * Feature: messaging-immersive-thread
 * On phones and small tablets an open conversation fills the screen like a chat app. These
 * hooks keep that layer above the on-screen keyboard and tell the page around it what is
 * happening. Everything they change is restored when the conversation closes.
 */
import { useEffect, type RefObject } from "react";

/** The single-pane layout (phones and small tablets): below the lg breakpoint. */
export const SINGLE_PANE_QUERY = "(max-width: 1023.98px)";

/**
 * Set on <html> while an open conversation fills the screen. The shell can hide its header,
 * bottom bar and footer below lg with it, e.g. `max-lg:[html[data-immersive=chat]_&]:hidden`.
 */
export const IMMERSIVE_ATTRIBUTE = "data-immersive";
export const IMMERSIVE_CHAT = "chat";

/** The keyboard counts as open once it takes more than this from the visible height. */
const KEYBOARD_MIN_PX = 120;

/**
 * Keeps a full-screen layer inside the part of the screen the keyboard leaves visible.
 *
 * Phones resize only the visual viewport when the keyboard opens (iOS Safari, and Chrome on
 * Android since 108), so a fixed layer would keep its composer behind the keyboard. While
 * `active`, the layer gets `--chat-vh` (the visible height) and `--chat-top` (how far the
 * visible area has moved down), plus `data-keyboard="open"` while the keyboard is up, so the
 * composer can drop its home-indicator padding. Pinch zoom is left alone.
 */
export function useVisualViewportFit(ref: RefObject<HTMLElement | null>, active: boolean) {
  useEffect(() => {
    const el = ref.current;
    const viewport = typeof window === "undefined" ? null : window.visualViewport;
    if (!active || !el || !viewport) return;
    let frame = 0;
    const reset = () => {
      el.style.removeProperty("--chat-vh");
      el.style.removeProperty("--chat-top");
      delete el.dataset.keyboard;
    };
    const apply = () => {
      frame = 0;
      if (viewport.scale > 1.01) {
        reset();
        return;
      }
      el.style.setProperty("--chat-vh", `${Math.round(viewport.height)}px`);
      el.style.setProperty("--chat-top", `${Math.max(0, Math.round(viewport.offsetTop))}px`);
      el.dataset.keyboard = window.innerHeight - viewport.height > KEYBOARD_MIN_PX ? "open" : "closed";
    };
    const schedule = () => {
      if (!frame) frame = window.requestAnimationFrame(apply);
    };
    apply();
    viewport.addEventListener("resize", schedule);
    viewport.addEventListener("scroll", schedule);
    return () => {
      if (frame) window.cancelAnimationFrame(frame);
      viewport.removeEventListener("resize", schedule);
      viewport.removeEventListener("scroll", schedule);
      reset();
    };
  }, [ref, active]);
}

/**
 * While an open conversation fills the screen: marks <html> for the shell (see
 * IMMERSIVE_ATTRIBUTE) and, in the single-pane layout, stops the page behind the layer from
 * scrolling or pulling to refresh.
 */
export function useImmersiveDocument(active: boolean) {
  useEffect(() => {
    if (!active) return;
    const root = document.documentElement;
    const previous = { overflow: root.style.overflow, overscroll: root.style.overscrollBehaviorY };
    const singlePane = window.matchMedia(SINGLE_PANE_QUERY);
    const lock = () => {
      root.style.overflow = singlePane.matches ? "hidden" : previous.overflow;
      root.style.overscrollBehaviorY = singlePane.matches ? "none" : previous.overscroll;
    };
    root.setAttribute(IMMERSIVE_ATTRIBUTE, IMMERSIVE_CHAT);
    lock();
    singlePane.addEventListener("change", lock);
    return () => {
      singlePane.removeEventListener("change", lock);
      root.removeAttribute(IMMERSIVE_ATTRIBUTE);
      root.style.overflow = previous.overflow;
      root.style.overscrollBehaviorY = previous.overscroll;
    };
  }, [active]);
}
