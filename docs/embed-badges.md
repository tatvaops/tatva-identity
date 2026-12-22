# Embeddable badges and cards

Members and organisations can show their IDENTITI presence on their own
website in two ways. Both link back to the canonical public page.

| What | URL | Use |
| --- | --- | --- |
| SVG badge, person | `/badge/person/<handle>.svg` | `<img>` inside a link |
| SVG badge, organisation | `/badge/company/<slug>.svg` | `<img>` inside a link |
| Card, person | `/embed/person/<handle>` | `<iframe>` |
| Card, organisation | `/embed/company/<slug>` | `<iframe>` |

`<slug>` is the organisation slug whatever its kind (service brand, product
brand or company).

Badge URLs end in `.svg`. The bare path (`/badge/person/<handle>`) returns the
same image, but always link the `.svg` form: the session proxy (`src/proxy.ts`)
skips image paths, so the badge is served as an image to everyone, including a
signed-in member who has not finished onboarding (the bare path would redirect
them to `/onboarding`). A handle that itself ends in `.svg` is linked as
`<handle>.svg.svg`; the snippet helper does this for you.

## What they show

- The IDENTITI mark, the name and, on the card, the avatar or logo (a monogram
  when none is stored), the headline or tagline, and the city when the record
  shows its location publicly.
- Only verifications that are true on the record:
  - people: `Identity verified`, `Employment verified`, `Trade verified`
  - organisations: `GST verified`, `KYC verified`
- With no verification the line reads `Profile on IDENTITI`. The badge, the
  card, the alt text and the snippets never say "verified" unless a flag is true.
- Demonstration (seed) records carry a `Demo` label. On the card it sits beside
  the name and on the one-line badge before the name, so it is never the part
  that gets cut off when space is short.
- No scores, ratings or counts.

## Options

| Parameter | Values | Applies to |
| --- | --- | --- |
| `theme` | `light` (default), `dark` | badge and card |
| `size` | `md` (default, 64px high), `sm` (28px high, one line) | badge only |

Unknown values fall back to the default.

## Snippets

Badge:

```html
<a href="https://<origin>/professionals/<handle>" target="_blank" rel="noopener"><img src="https://<origin>/badge/person/<handle>.svg" alt="<Name> on IDENTITI" height="64" style="border:0" loading="lazy"></a>
```

Card:

```html
<iframe src="https://<origin>/embed/person/<handle>" title="<Name> on IDENTITI" width="380" height="204" style="border:0;max-width:100%" loading="lazy"></iframe>
```

The card fills the iframe, so other sizes work. The name, the `Demo` label and
the link are always shown. Verification chips are shown in whole rows only: in
a short or narrow iframe a row that does not fit is left out, never cut in half
(browsers without CSS `round()` clip instead). 204px fits two full rows.

### Generating snippets in code

`src/lib/embed/snippets.ts` is pure (no I/O) and safe in client components:

```ts
import { buildEmbedSnippets } from "@/lib/embed/snippets";

const s = buildEmbedSnippets(
  { kind: "person", handle: profile.handle, name: profile.fullName, occupationMode: profile.occupationMode },
  { theme: "dark", size: "sm" }, // optional; origin defaults to NEXT_PUBLIC_APP_ORIGIN
);
// s.profileUrl, s.badgeUrl, s.embedUrl, s.badgeHtml, s.badgeMarkdown, s.iframeHtml, s.altText

buildEmbedSnippets({ kind: "company", slug: org.slug, name: org.name, passportKind: org.passportKind });
```

Also exported: `badgePath`, `embedPath`, `embedProfilePath` (site-relative),
`BADGE_HEIGHT`, `EMBED_CARD_SIZE`. A "Get your badge" panel can show
`s.badgeUrl` in an `<img>` as the live preview and offer `s.badgeHtml` and
`s.iframeHtml` to copy.

## Privacy and visibility

- Both surfaces read with the cookie-less anon key, never the viewer's session,
  so the output is exactly what an anonymous visitor may see and is safe to
  cache. Row level security hides admin-hidden records and switched-off
  demonstration data; those, and unknown handles or slugs, answer **404**.
- A person's location is shown only when their location audience is public.
- A badge placed before a handle change keeps working: the old handle resolves
  to the current profile.
- If the database cannot be read the badge answers **503** (`no-store`) rather
  than a wrong badge.

## Caching

Badges: `Cache-Control: public, max-age=60, s-maxage=300, stale-while-revalidate=60`.
A browser reuses a badge for one minute, a shared cache for five, and a stale
copy may be served for one more minute while it is refreshed. After that the
cache has to ask again, so a change in verification, name or visibility reaches
every embedded badge within about seven minutes, however rarely the host page
is viewed. There is deliberately no long stale window and no `stale-if-error`:
a revoked verification or a hidden record must not keep showing. 404 and 503
are not cached.

Cards are rendered per request and are not indexed (`noindex` metadata and
`X-Robots-Tag`).

## Framing

Every route sends `X-Frame-Options: DENY` and `frame-ancestors 'none'`.
`next.config.ts` has one extra rule for `/embed/:path+` that replaces those two
headers (`frame-ancestors *`), so only the cards can be framed by other sites.
`src/lib/embed/framing-headers.test.ts` checks that `/embed/...` is frameable
and that other routes, including `/badge/...`, `/embed` and `/embedded`, are not.

The card pages still pass through the session proxy. A visitor who is signed in
to IDENTITI in the same browser and has not finished onboarding is redirected
to `/onboarding`, which cannot be framed, so they see an empty frame. Fixing
that needs `embed/` (and, for the bare form, `badge/`) excluded in the
`src/proxy.ts` matcher; both surfaces are anonymous by design.

If the record is missing or hidden the card shows a plain "Not available"
notice, and "Temporarily unavailable" if the read failed; both follow
`?theme=dark`.

The cards contain no forms, session UI or actions, only a link that opens the
public page in a new tab with `rel="noopener"`.

## Files

- `src/lib/embed/subject.ts`: what a badge may say (labels, demo flag, monogram).
- `src/lib/embed/badge-svg.ts`: SVG renderer and XML escaping.
- `src/lib/embed/load.ts`: anonymous loaders.
- `src/lib/embed/load-errors.ts`: which read errors may fall back to the older column set.
- `src/lib/embed/badge-key.ts`: the `.svg` suffix on badge URLs.
- `src/lib/embed/badge-response.ts`: shared response for the badge routes.
- `src/lib/embed/snippets.ts`: snippet generator.
- `src/app/badge/{person/[handle],company/[slug]}/route.ts`
- `src/app/embed/layout.tsx`, `embed-card.tsx`, `embed-notice.tsx`, `embed-not-found-notice.tsx`, `embed-theme.ts`, `not-found.tsx`, `{person/[handle],company/[slug]}/page.tsx`
