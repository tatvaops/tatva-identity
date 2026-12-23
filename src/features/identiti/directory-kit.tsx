"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useRef, useState, useSyncExternalStore, useTransition, type ReactNode } from "react";
import { ChevronDown, LoaderCircle, Search, SlidersHorizontal, X } from "lucide-react";
import { OrgMonogram, orgInitials } from "@/components/identity/visuals";
import { WatchedImg } from "@/components/identity/watched-img";
import { useSession } from "@/components/providers/session-provider";
import { Drawer, DrawerClose, DrawerContent, DrawerTitle } from "@/components/ui/drawer";
import { KeepCurrentInView } from "@/components/ui/keep-current-in-view";
import { DirectoryMasthead } from "@/features/identiti/directory-masthead";
import {
  DIRECTORY_CTA,
  DIRECTORY_CTA_QUIET,
  toolbarHref,
  toolbarPills,
  type ToolbarPill,
  type ToolbarSelect,
  type ToolbarText,
  type ToolbarToggle,
} from "@/features/identiti/directory-shared";
import { publicMediaUrl } from "@/lib/media/public-url";
import { cn } from "@/lib/utils";

/**
 * Shared kit for every directory: a light masthead, the one filter toolbar
 * (a GET form that updates on change, with a Filters sheet on phones), and the
 * media surfaces (cover + logo) with a quiet fallback when a record has no image.
 */

/* ------------------------------------------------------------------ */
/* Masthead                                                            */
/* ------------------------------------------------------------------ */

/**
 * Directory masthead with the page's own action styling and no rule under it
 * (the tabs passed as children carry one). A thin wrapper over the one
 * DirectoryMasthead, so every directory shares its type scale.
 */
export function DirectoryHead({
  eyebrow,
  title,
  body,
  action,
  children,
  count,
}: Readonly<{
  eyebrow: string;
  title: string;
  body: ReactNode;
  action?: ReactNode;
  /** Tabs under the head (DirectoryTabs). */
  children?: ReactNode;
  /** Live count that opens the lead ("12 organisations."), from live rows only. */
  count?: ReactNode;
}>) {
  return (
    <DirectoryMasthead micro={eyebrow} title={title} body={body} count={count} actionTone="quiet" rule={false} tabs={children}>
      {action}
    </DirectoryMasthead>
  );
}

/**
 * Publisher action of a directory masthead ("Create organisation", "List your
 * services"). Filled for a signed-in member, who can act on it; an outline for
 * a signed-out visitor, so the directory's search stays the one primary action.
 * `tone="quiet"` keeps the outline for everyone, for an action most readers
 * cannot take: posting a job or gig needs an organisation, and the boards are
 * read mostly by workers.
 */
export function DirectoryAction({ href, children, tone }: Readonly<{ href: string; children: ReactNode; tone?: "quiet" }>) {
  const { userId } = useSession();
  return (
    <Link href={href} className={tone === "quiet" || !userId ? DIRECTORY_CTA_QUIET : DIRECTORY_CTA}>
      {children}
    </Link>
  );
}

/** Link tabs that tie sibling directories together (Companies / Service brands / Product brands). */
export function DirectoryTabs({
  tabs,
  label,
  current,
}: Readonly<{
  /**
   * `shortLabel` is shown instead of `label` below 390px, where the three organisation tabs would
   * otherwise scroll. Screen readers hear the full label at every width.
   */
  tabs: ReadonlyArray<{ href: string; label: string; shortLabel?: string; count?: number | null }>;
  label: string;
  /** The tab to mark as the current page. Defaults to the tab whose address is the current path. */
  current?: string;
}>) {
  const pathname = usePathname();
  const selected = current ?? pathname;
  return (
    <nav aria-label={label} className="-mx-4 mt-4 overflow-x-auto px-4 [scrollbar-width:none] sm:mx-0 sm:px-0 [&::-webkit-scrollbar]:hidden">
      <ul className="flex min-w-max items-center gap-1 border-b border-border">
        {tabs.map((tab) => {
          const active = selected === tab.href;
          return (
            <li key={tab.href}>
              <Link
                href={tab.href}
                aria-current={active ? "page" : undefined}
                // px-2 on phones: the three organisation tabs then fit a 390px screen, so the strip does not scroll to a different offset on each sibling page.
                // Narrower phones (down to 320px) fit them with the first tab's short label; min-w-11 keeps that short tab a 44px touch target.
                className={cn(
                  "relative -mb-px inline-flex min-h-11 min-w-11 items-center justify-center gap-1.5 border-b-2 px-2 text-sm font-medium transition-colors duration-150 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring motion-reduce:transition-none sm:px-3",
                  active
                    ? "border-brand text-foreground"
                    : "border-transparent text-muted-foreground hover:border-border-strong hover:text-foreground",
                )}
              >
                {tab.shortLabel ? (
                  <>
                    <span aria-hidden className="min-[390px]:hidden">
                      {tab.shortLabel}
                    </span>
                    <span className="sr-only min-[390px]:not-sr-only">{tab.label}</span>
                  </>
                ) : (
                  tab.label
                )}
                {typeof tab.count === "number" ? (
                  <span className="text-xs font-normal tabular-nums text-muted-foreground">{tab.count.toLocaleString("en-IN")}</span>
                ) : null}
              </Link>
            </li>
          );
        })}
      </ul>
      <KeepCurrentInView current={selected} />
    </nav>
  );
}

/* ------------------------------------------------------------------ */
/* Toolbar                                                             */
/* ------------------------------------------------------------------ */

export type { ToolbarPill, ToolbarSelect, ToolbarText, ToolbarToggle } from "@/features/identiti/directory-shared";

const FIELD =
  "h-11 w-full min-w-0 rounded-lg border border-input bg-white text-sm text-foreground shadow-[0_1px_2px_rgb(15_23_42/0.04)] text-ellipsis outline-none transition-[border-color,box-shadow] duration-150 ease-out placeholder:text-muted-foreground hover:border-border-strong focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/25 motion-reduce:transition-none";

const TOOLBAR_BUTTON =
  "h-11 shrink-0 cursor-pointer items-center justify-center gap-2 rounded-lg border border-input bg-white px-3.5 text-sm font-medium text-foreground shadow-[0_1px_2px_rgb(15_23_42/0.04)] outline-none transition-[border-color,background-color,box-shadow] duration-150 ease-out hover:border-border-strong hover:bg-surface-muted focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/25 motion-reduce:transition-none";

/** Label every directory uses on the toolbar's submit button. */
export const TOOLBAR_SUBMIT_LABEL = "Search";

function TextField({ field, type = "text", icon, className }: Readonly<{ field: ToolbarText; type?: "text" | "search"; icon?: ReactNode; className?: string }>) {
  const mark = icon ?? field.icon;
  return (
    <label className={cn("relative block min-w-0", className)}>
      <span className="sr-only">{field.label}</span>
      {mark ? (
        <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-muted-foreground [&_svg]:size-4" aria-hidden>
          {mark}
        </span>
      ) : null}
      <input
        id={field.id}
        type={type}
        name={field.name}
        defaultValue={field.value ?? ""}
        placeholder={field.placeholder}
        autoComplete="off"
        enterKeyHint="search"
        className={cn(FIELD, mark ? "pl-9 pr-3" : "px-3")}
      />
    </label>
  );
}

function SelectField({ select, className, visibleLabel = false }: Readonly<{ select: ToolbarSelect; className?: string; visibleLabel?: boolean }>) {
  const known = !select.value || select.options.some(([value]) => value === select.value);
  return (
    <label className={cn("block min-w-0", className)}>
      <span className={visibleLabel ? "mb-1.5 block text-[13px] font-medium text-foreground" : "sr-only"}>{select.label}</span>
      <span className="relative block min-w-0">
        <select
          id={visibleLabel ? undefined : select.id}
          name={select.name}
          defaultValue={select.value ?? ""}
          className={cn(FIELD, "cursor-pointer appearance-none truncate pl-3 pr-8")}
        >
          <option value="">{select.anyLabel}</option>
          {known ? null : <option value={select.value}>{select.value}</option>}
          {select.options.map(([value, text]) => (
            <option key={value} value={value}>
              {text}
            </option>
          ))}
        </select>
        <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
      </span>
    </label>
  );
}

function ToggleField({ toggle, className, inSheet = false }: Readonly<{ toggle: ToolbarToggle; className?: string; inSheet?: boolean }>) {
  return (
    <label
      className={cn(
        "h-11 shrink-0 cursor-pointer items-center gap-2 whitespace-nowrap rounded-lg border border-input bg-white px-3 text-sm text-foreground shadow-[0_1px_2px_rgb(15_23_42/0.04)] transition-colors duration-150 ease-out hover:border-border-strong has-[:checked]:border-brand/50 has-[:checked]:bg-[color-mix(in_srgb,var(--brand)_6%,white)] has-[:checked]:text-brand has-[:focus-visible]:ring-[3px] has-[:focus-visible]:ring-ring/25 motion-reduce:transition-none",
        className,
      )}
    >
      <input
        id={inSheet ? undefined : toggle.id}
        type="checkbox"
        name={toggle.name}
        value={toggle.value ?? "1"}
        defaultChecked={Boolean(toggle.checked)}
        className="size-4 accent-brand"
      />
      {toggle.label}
    </label>
  );
}

const noStore = () => () => {};

/** False on the server and until the page has hydrated, true afterwards. */
function useHydrated() {
  return useSyncExternalStore(
    noStore,
    () => true,
    () => false,
  );
}

function formValues(form: HTMLFormElement | null): Record<string, string> {
  const values: Record<string, string> = {};
  if (!form) return values;
  for (const [key, value] of new FormData(form).entries()) {
    if (typeof value === "string" && value.trim()) values[key] = value.trim();
  }
  return values;
}

/**
 * The one filter toolbar of every directory: a bare row of white 44px fields
 * (search, then text filters, selects and toggles) and one small "Search"
 * button, with the active filters listed underneath as removable pills.
 *
 * It is a plain GET form, so it works without script. With script, selects and
 * toggles apply as soon as they change and the route updates in place. When
 * the row has no room for the extra fields (phones, narrow columns) they move
 * into a "Filters" sheet and the row keeps the search field.
 *
 * Without script (or before the page hydrates) the sheet cannot open, so the
 * narrow row's "Filters" control is a plain checkbox instead: ticking it shows
 * the same fields and the Search button under the row, by CSS alone.
 */
export function DirectoryToolbar({
  path,
  label,
  search,
  texts = [],
  selects = [],
  toggles = [],
  hidden = {},
  clearHref,
  extraPills = [],
  showActive = true,
  className,
}: Readonly<{
  path: string;
  /** Accessible name of the search form. */
  label: string;
  search: ToolbarText;
  texts?: ReadonlyArray<ToolbarText>;
  selects?: ReadonlyArray<ToolbarSelect>;
  toggles?: ReadonlyArray<ToolbarToggle>;
  /** Params carried through unchanged (for example a brand scope). */
  hidden?: Readonly<Record<string, string | undefined>>;
  /** Where "Clear filters" goes. Defaults to the path with the `hidden` params. */
  clearHref?: string;
  /** Active filters set outside the toolbar (for example by a tab row). */
  extraPills?: ReadonlyArray<ToolbarPill>;
  /** Set false when the page lists the active filters itself. */
  showActive?: boolean;
  className?: string;
}>) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [sheetOpen, setSheetOpen] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);
  const sheetRef = useRef<HTMLFormElement>(null);
  const hydrated = useHydrated();

  const current: Record<string, string | undefined> = { ...hidden, [search.name]: search.value };
  for (const field of [...texts, ...selects]) current[field.name] = field.value;
  for (const toggle of toggles) current[toggle.name] = toggle.checked ? (toggle.value ?? "1") : undefined;
  // Fields are uncontrolled and remount when the address changes, so Clear and Back never leave stale text.
  const currentHref = toolbarHref(path, current);

  const go = (values: Record<string, string | undefined>) => {
    const href = toolbarHref(path, values);
    if (href === currentHref) return;
    startTransition(() => router.push(href, { scroll: false }));
  };

  const extras = texts.length + selects.length + toggles.length;
  const activeExtras =
    [...texts, ...selects].filter((field) => field.value?.trim()).length + toggles.filter((toggle) => toggle.checked).length;
  const pills = showActive ? [...toolbarPills({ path, search, texts, selects, toggles, hidden }), ...extraPills] : [];
  const reset = clearHref ?? toolbarHref(path, hidden);
  /**
   * Shown only where the row has room; the fields stay in the form either way so their values are kept.
   * In a narrow row they also show, one per line under the search field, while the script-free
   * "Filters" checkbox ([data-more]) is ticked.
   */
  const wide =
    "hidden @2xl:block @max-2xl:order-3 @max-2xl:group-has-[input[data-more]:checked]/toolbar:block @max-2xl:group-has-[input[data-more]:checked]/toolbar:basis-full";
  const filterCount =
    activeExtras > 0 ? (
      <span className="grid size-5 place-items-center rounded-full bg-brand text-[11px] font-semibold tabular-nums text-white">
        {activeExtras}
        <span className="sr-only"> active</span>
      </span>
    ) : null;

  return (
    <div className={cn("@container min-w-0", className)}>
      <form
        key={currentHref}
        ref={formRef}
        method="get"
        action={path}
        role="search"
        aria-label={label}
        className="group/toolbar flex min-w-0 flex-wrap items-center gap-2 @2xl:flex-nowrap"
        onSubmit={(event) => {
          event.preventDefault();
          go(formValues(event.currentTarget));
        }}
        onChange={(event) => {
          const target = event.target;
          if (target instanceof HTMLSelectElement || (target instanceof HTMLInputElement && target.type === "checkbox")) {
            go(formValues(event.currentTarget));
          }
        }}
      >
        {Object.entries(hidden).map(([key, value]) => (value ? <input key={key} type="hidden" name={key} value={value} /> : null))}
        <TextField
          field={search}
          type="search"
          icon={pending ? <LoaderCircle className="text-brand motion-safe:animate-spin" /> : <Search />}
          className={extras > 0 ? "flex-1 @2xl:flex-[1.6]" : "flex-1"}
        />
        {texts.map((text) => (
          <TextField key={text.name} field={text} className={cn(wide, "flex-1 @2xl:max-w-[14rem]")} />
        ))}
        {selects.map((select) => (
          <SelectField key={select.name} select={select} className={cn(wide, "flex-1 @2xl:max-w-[13.5rem]")} />
        ))}
        {toggles.map((toggle) => (
          <ToggleField
            key={toggle.name}
            toggle={toggle}
            className="hidden @2xl:inline-flex @max-2xl:order-3 @max-2xl:group-has-[input[data-more]:checked]/toolbar:flex @max-2xl:group-has-[input[data-more]:checked]/toolbar:basis-full"
          />
        ))}
        <button
          type="submit"
          className={cn(
            TOOLBAR_BUTTON,
            extras > 0
              ? "hidden @2xl:inline-flex @max-2xl:order-4 @max-2xl:group-has-[input[data-more]:checked]/toolbar:inline-flex @max-2xl:group-has-[input[data-more]:checked]/toolbar:basis-full"
              : "inline-flex",
          )}
        >
          {TOOLBAR_SUBMIT_LABEL}
        </button>
        {extras > 0 && hydrated ? (
          <button
            type="button"
            className={cn(TOOLBAR_BUTTON, "inline-flex @2xl:hidden")}
            onClick={() => setSheetOpen(true)}
            aria-haspopup="dialog"
          >
            <SlidersHorizontal className="size-4 text-muted-foreground" aria-hidden />
            Filters
            {filterCount}
          </button>
        ) : null}
        {extras > 0 && !hydrated ? (
          // Same look as the button above. The checkbox has no name, so it is never sent with the form.
          <label
            className={cn(
              TOOLBAR_BUTTON,
              "inline-flex @2xl:hidden has-[:checked]:border-brand/50 has-[:checked]:text-brand has-[:focus-visible]:border-ring has-[:focus-visible]:ring-[3px] has-[:focus-visible]:ring-ring/25",
            )}
          >
            <input type="checkbox" data-more="" className="sr-only" />
            <SlidersHorizontal className="size-4 text-muted-foreground" aria-hidden />
            Filters
            {filterCount}
          </label>
        ) : null}
      </form>

      {pills.length > 0 ? (
        <ul aria-label="Active filters" className="mt-2.5 flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-2">
          {pills.map((pill) => (
            <li key={`${pill.label}:${pill.value}`} className="min-w-0 max-w-full">
              <Link
                href={pill.href}
                scroll={false}
                className="group/pill relative inline-flex h-7 max-w-full min-w-0 items-center gap-1 rounded-full border border-border bg-white pl-2.5 pr-1.5 text-xs text-text-secondary transition-colors duration-150 ease-out before:absolute before:-inset-y-2 before:inset-x-0 hover:border-border-strong focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transition-none"
              >
                {pill.label ? <span className="shrink-0 text-muted-foreground">{pill.label}:</span> : null}
                <span className="truncate font-medium text-foreground">{pill.value}</span>
                <X className="size-3 shrink-0 text-muted-foreground group-hover/pill:text-foreground" aria-hidden />
                <span className="sr-only">Remove filter</span>
              </Link>
            </li>
          ))}
          <li>
            <Link
              href={reset}
              scroll={false}
              className="relative ml-1 inline-flex h-7 items-center rounded-sm text-[13px] font-medium text-brand before:absolute before:-inset-y-2 before:inset-x-0 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              Clear filters
            </Link>
          </li>
        </ul>
      ) : null}

      {extras > 0 ? (
        <Drawer open={sheetOpen} onOpenChange={setSheetOpen}>
          <DrawerContent>
            <div className="-mx-3.5 flex items-center justify-between gap-3 border-b border-border px-3.5 pb-2.5 sm:-mx-4 sm:px-4">
              <DrawerTitle className="text-base font-semibold tracking-[-0.015em] text-foreground">Filters</DrawerTitle>
              <DrawerClose className="-mr-2 grid size-11 shrink-0 place-items-center rounded-full text-muted-foreground hover:bg-[color-mix(in_srgb,var(--foreground)_6%,transparent)] hover:text-foreground">
                <X className="size-4" aria-hidden />
                <span className="sr-only">Close</span>
              </DrawerClose>
            </div>
            <form
              key={currentHref}
              ref={sheetRef}
              method="get"
              action={path}
              aria-label={`${label}: filters`}
              className="mt-4 space-y-3.5"
              onSubmit={(event) => {
                event.preventDefault();
                // Start from the row (it may hold search text not applied yet), then take every filter from the sheet.
                const next: Record<string, string | undefined> = { ...current, ...formValues(formRef.current) };
                const picked = formValues(event.currentTarget);
                for (const field of [...texts, ...selects, ...toggles]) next[field.name] = picked[field.name];
                setSheetOpen(false);
                go(next);
              }}
            >
              {Object.entries(hidden).map(([key, value]) => (value ? <input key={key} type="hidden" name={key} value={value} /> : null))}
              {search.value ? <input type="hidden" name={search.name} value={search.value} /> : null}
              {texts.map((text) => (
                <div key={text.name} className="space-y-1.5">
                  <span className="block text-[13px] font-medium text-foreground" aria-hidden>
                    {text.label}
                  </span>
                  <TextField field={{ ...text, id: undefined }} />
                </div>
              ))}
              {selects.map((select) => (
                <SelectField key={select.name} select={select} visibleLabel />
              ))}
              {toggles.map((toggle) => (
                <ToggleField key={toggle.name} toggle={toggle} inSheet className="flex w-full" />
              ))}
              <div className="flex items-center gap-2 pt-1">
                <button type="submit" className={cn(TOOLBAR_BUTTON, "inline-flex flex-1")}>
                  Show results
                </button>
                {pills.length > 0 || activeExtras > 0 || search.value ? (
                  <Link
                    href={reset}
                    scroll={false}
                    onClick={() => setSheetOpen(false)}
                    className="inline-flex h-11 shrink-0 items-center rounded-lg px-3 text-sm font-medium text-brand hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    Clear filters
                  </Link>
                ) : null}
              </div>
            </form>
          </DrawerContent>
        </Drawer>
      ) : null}
    </div>
  );
}

/** "Showing 24 of 53 organisations" line. `chips` name a scope the list is held to (for example a brand). */
export function ResultLine({
  summary,
  chips = [],
  children,
}: Readonly<{
  summary: string;
  chips?: ReadonlyArray<readonly [label: string, value: string]>;
  children?: ReactNode;
}>) {
  return (
    <div className="mb-3 flex min-w-0 flex-wrap items-center gap-x-2.5 gap-y-1.5" aria-live="polite">
      <p className="text-[13px] tabular-nums text-muted-foreground">{summary}</p>
      {chips.map(([label, value]) => (
        <span
          key={label}
          className="inline-flex max-w-full min-w-0 items-center gap-1 rounded-full border border-border bg-white px-2.5 py-0.5 text-xs text-text-secondary"
        >
          <span className="text-muted-foreground">{label}</span>
          <span className="truncate font-medium text-foreground">{value}</span>
        </span>
      ))}
      {children}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Media                                                               */
/* ------------------------------------------------------------------ */

const FALLBACK_SURFACE = {
  backgroundColor: "color-mix(in srgb, var(--brand) 5%, #f6f7fa)",
  backgroundImage:
    "linear-gradient(to right, color-mix(in srgb, var(--brand) 7%, transparent) 1px, transparent 1px), linear-gradient(to bottom, color-mix(in srgb, var(--brand) 7%, transparent) 1px, transparent 1px)",
  backgroundSize: "22px 22px",
} as const;

/**
 * Cover image at a fixed aspect. With no usable image it shows a light grid
 * surface and, when `mark` is given, one small monogram chip. Never text.
 */
export function CoverMedia({
  src,
  alt = "",
  mark,
  className,
  imgClassName,
}: Readonly<{
  src?: string | null;
  alt?: string;
  /** Name used for the small monogram chip on the fallback. Omit when a logo sits on the cover. */
  mark?: string;
  className?: string;
  imgClassName?: string;
}>) {
  const url = publicMediaUrl(src);
  const [failed, setFailed] = useState(false);
  const show = Boolean(url) && !failed;
  return (
    <div className={cn("relative overflow-hidden bg-surface-muted", className)}>
      {show ? (
        <WatchedImg
          src={url!}
          alt={alt}
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          onBroken={() => setFailed(true)}
          className={cn(
            "absolute inset-0 size-full object-cover transition-transform duration-200 ease-out group-hover:scale-[1.02] motion-reduce:transition-none motion-reduce:group-hover:scale-100",
            imgClassName,
          )}
        />
      ) : (
        <div className="absolute inset-0" style={FALLBACK_SURFACE} aria-hidden>
          <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top_right,rgba(255,255,255,0.9),transparent_65%)]" />
          {mark ? (
            <span className="absolute bottom-3 left-3 grid size-9 place-items-center rounded-lg border border-border bg-white text-[13px] font-semibold text-brand shadow-[0_1px_2px_rgb(15_23_42/0.06)]">
              {orgInitials(mark)}
            </span>
          ) : null}
        </div>
      )}
    </div>
  );
}

const LOGO_SIZES = {
  sm: { px: 40, radius: "rounded-lg" },
  md: { px: 48, radius: "rounded-[10px]" },
  lg: { px: 56, radius: "rounded-xl" },
} as const;

/**
 * Organisation logo tile for directory cards. It is the shared OrgMonogram
 * (brand-tint tile, sans initials); a real logo covers it on a white ground,
 * so a transparent logo never shows the tint through.
 *
 * OrgMonogram sizes itself inline, so a caller that needs another size at a
 * breakpoint must use important classes (for example `sm:size-14!`).
 */
export function LogoTile({
  src,
  name,
  size = "md",
  className,
}: Readonly<{ src?: string | null; name: string; size?: keyof typeof LOGO_SIZES; className?: string }>) {
  const spec = LOGO_SIZES[size];
  return (
    <OrgMonogram
      name={name}
      src={src}
      size={spec.px}
      className={cn(spec.radius, "shadow-[0_1px_2px_rgb(15_23_42/0.06)]", className)}
    />
  );
}
