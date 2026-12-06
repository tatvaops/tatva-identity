# Accessibility report

## Method

`@axe-core/playwright` inside `e2e/public/public-routes.spec.ts`, tags `wcag2a`, `wcag2aa`, `wcag21a`, `wcag21aa`, `wcag22aa`, on 16 public routes at desktop 1440x900 and Pixel 7, against a local production build on the dev Supabase data. The test fails only on **critical** violations; all violations are attached to the test result as JSON (`axe-<project>` attachment). One run so far, before commit `d1a062f`.

This is an automated scan. No screen-reader, keyboard-only or zoom testing was done, and no signed-in page was scanned.

## Results

| Impact | Rule | Where | Status |
| --- | --- | --- | --- |
| Critical | `aria-allowed-attr` (1 node) | Header search input declared `aria-expanded` without a role that allows it. Failed `/` and `/search?q=site` on both viewports | **Fixed** in `d1a062f` (`role="combobox"` in `src/features/search/search-box.tsx`). Not yet re-run |
| Serious | `label-content-name-mismatch` | Global chrome, every scanned page | Open, being fixed by the accessibility workstream |
| Serious | `color-contrast` | `/projects`, `/forums` | Open, being fixed by the accessibility workstream |

The other 14 routes had no critical violation (the axe step passed before the console check failed). Per-node counts for the serious findings would be in the run's HTML report attachments, but no `playwright-report/` directory was retained on this machine, so they are not available here.

Structure checks from the same run: every one of the 16 routes renders exactly one `h1`. The layout has a "Skip to content" link targeting `#main-content` (visible in the page snapshots in `test-results/*/error-context.md`).

## Not done

- Re-run after `d1a062f` and after the accessibility workstream lands.
- Scans of detail pages, forms, dialogs, the operator console and signed-in pages.
- Manual testing: keyboard order and focus visibility, screen reader announcements (search combobox, toasts, upload progress), 200% zoom, reduced motion.
- Contrast check of the brand palette tokens in `src/app/globals.css` as a whole.
