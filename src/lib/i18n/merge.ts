/**
 * Pure helpers for locale dictionaries: key-by-key English fallback and
 * `{placeholder}` formatting. No framework imports, so this runs on the server,
 * in the browser and under `tsx --test`.
 */

export type MessageTree = { readonly [key: string]: string | MessageTree };

/** Every key optional at every depth; leaves stay plain strings. */
export type DeepPartial<T> = {
  [K in keyof T]?: T[K] extends string ? string : DeepPartial<T[K]>;
};

const PLACEHOLDER = /\{(\w+)\}/g;

function isTree(value: unknown): value is MessageTree {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** Sorted, de-duplicated placeholder names in a message, e.g. `["phone"]`. */
export function placeholdersOf(message: string): string[] {
  const names = new Set<string>();
  for (const match of message.matchAll(PLACEHOLDER)) names.add(match[1]);
  return [...names].sort();
}

function samePlaceholders(a: string, b: string) {
  const left = placeholdersOf(a);
  const right = placeholdersOf(b);
  return left.length === right.length && left.every((name, index) => name === right[index]);
}

function mergeTree(base: MessageTree, override: unknown, skip: ReadonlySet<string>): MessageTree {
  const source = isTree(override) ? override : undefined;
  const out: Record<string, string | MessageTree> = {};
  for (const key of Object.keys(base)) {
    const fallback = base[key];
    const candidate = skip.has(key) ? undefined : source?.[key];
    if (typeof fallback === "string") {
      // A translation is used only when it is a non-empty string that keeps the
      // same placeholders as English; anything else falls back to English.
      out[key] =
        typeof candidate === "string" && candidate.trim() !== "" && samePlaceholders(candidate, fallback)
          ? candidate
          : fallback;
    } else {
      out[key] = mergeTree(fallback, candidate, new Set());
    }
  }
  return out;
}

/**
 * Deep-merge a partial locale dictionary over the English base. The result
 * always has exactly the shape of `base`: missing, empty or malformed
 * translations fall back key by key, and keys unknown to English are dropped.
 * Top-level namespaces listed in `skipNamespaces` always stay English.
 */
export function mergeWithFallback<T extends MessageTree>(
  base: T,
  override: DeepPartial<T> | undefined,
  skipNamespaces: readonly string[] = [],
): T {
  return mergeTree(base, override, new Set(skipNamespaces)) as T;
}

/** Replace `{name}` placeholders. Unknown placeholders are left visible. */
export function formatMessage(message: string, values: Readonly<Record<string, string | number>>): string {
  return message.replace(PLACEHOLDER, (whole, name: string) =>
    Object.prototype.hasOwnProperty.call(values, name) ? String(values[name]) : whole,
  );
}
