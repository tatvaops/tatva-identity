/**
 * Operator switches for the project page. Both keys are registered in
 * src/lib/features/registry/projects.ts. They live in this plain module, not in a
 * "use client" file, so server pages and client components read the same string.
 */

/** One scannable project page instead of the tabbed one. Off: the tabbed layout. */
export const PROJECT_SINGLE_SCROLL_KEY = "projects-single-scroll";

/** The member's Accept / Decline card for projects that named them. Off: hidden, and not read. */
export const PROJECT_PENDING_MENTIONS_KEY = "projects-pending-mentions";
