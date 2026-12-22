import type { Metadata } from "next";
import { NotFoundBody } from "./not-found-body";

export const metadata: Metadata = { title: "Page not found" };

/**
 * notFound() thrown by a page in this group renders here, inside the group's
 * AppShell. So this is only the message: a plain section (no nested <main>, no
 * second header or wordmark, no duplicate ids). The root not-found builds its
 * own shell for addresses that match no route at all. The min-height only
 * centres the message between header and footer (same formula as error.tsx).
 */
export default function NetworkNotFound() {
  return (
    <section
      aria-labelledby="network-not-found-title"
      className="flex min-h-[max(22rem,calc(100dvh-24.5rem))] flex-col justify-center py-8 md:min-h-[max(24rem,calc(100dvh-18.75rem))]"
    >
      <NotFoundBody titleId="network-not-found-title" />
    </section>
  );
}
