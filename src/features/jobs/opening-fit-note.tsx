import Link from "next/link";
import { openingComparisonCopy, type OpeningComparison } from "@/lib/domain/opening-fit";

/** Honest comparison with the signed-in passport. Hidden when nobody is signed in. */
export function OpeningFitNote({
  comparison,
  noun,
}: Readonly<{
  comparison: OpeningComparison;
  noun: "role" | "gig";
}>) {
  const copy = openingComparisonCopy(comparison, noun);
  if (copy.sentences.length === 0 && !copy.action) return null;
  return (
    <section
      aria-label="Compared with your passport"
      className="rounded-xl border border-border bg-white px-4 py-3 shadow-[0_1px_2px_rgba(15,23,42,0.04)] sm:px-6 sm:py-4"
    >
      <h2 className="type-micro text-brand">Compared with your passport</h2>
      {copy.sentences.map((sentence) => (
        <p key={sentence} className="mt-1.5 text-sm leading-6 text-text-secondary">
          {sentence}
        </p>
      ))}
      {copy.action ? (
        <Link
          href={copy.action.href}
          className="mt-2 inline-flex min-h-11 items-center text-sm font-medium text-brand underline-offset-4 hover:underline focus-visible:underline focus-visible:outline-none sm:min-h-0"
        >
          {copy.action.label}
        </Link>
      ) : null}
    </section>
  );
}
