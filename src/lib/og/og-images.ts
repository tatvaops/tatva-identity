import type { ImageResponse } from "next/og";
import { renderOgCard } from "@/lib/og/og-card";
import { gigOgCard, jobOgCard, journalOgCard, organisationOgCard, personOgCard, projectOgCard } from "@/lib/og/og-data";

/** One call per entity route: `opengraph-image.tsx` and `twitter-image.tsx` stay one-liners. */

export const personOgImage = (handle: string): Promise<ImageResponse> => renderOgCard(personOgCard(handle, "profile"));
export const passportOgImage = (handle: string): Promise<ImageResponse> => renderOgCard(personOgCard(handle, "passport"));
export const organisationOgImage = (slug: string): Promise<ImageResponse> => renderOgCard(organisationOgCard(slug));
export const projectOgImage = (slugOrId: string): Promise<ImageResponse> => renderOgCard(projectOgCard(slugOrId));
export const jobOgImage = (id: string): Promise<ImageResponse> => renderOgCard(jobOgCard(id));
export const gigOgImage = (id: string): Promise<ImageResponse> => renderOgCard(gigOgCard(id));
export const journalOgImage = (slug: string): Promise<ImageResponse> => renderOgCard(journalOgCard(slug));
