import type { Dictionary } from "./dictionaries/en";
import type { DeepPartial } from "./merge";

export type { Dictionary };

/**
 * Namespaces that must stay English in every locale: legal, privacy and
 * security policy wording is not machine- or volunteer-translated.
 */
export const ENGLISH_ONLY_NAMESPACES = ["policy"] as const;
export type EnglishOnlyNamespace = (typeof ENGLISH_ONLY_NAMESPACES)[number];

/** What a non-English locale may provide: any subset of the English keys, minus policy wording. */
export type LocaleDictionary = DeepPartial<Omit<Dictionary, EnglishOnlyNamespace>>;
