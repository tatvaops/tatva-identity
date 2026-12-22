import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { IdentitiLockup } from "@/components/brand/identiti-mark";
import { MASTHEAD_EYEBROW } from "@/features/identiti/directory-masthead";
import { formatMessage } from "@/lib/i18n";
import { SKILL_LADDER, TRUST_PATH, TRUST_TITLE } from "@/lib/trust/content";
import type { SkillVerificationLevel } from "@/lib/types/identity";

/**
 * The rungs shown beside the form: where every skill starts, the one level a
 * member can reach through other members (an endorsement), and one that only
 * an organisation's confirmation gives. Labels and tooltips come from the
 * /trust content model, so this panel cannot drift from it. The rows carry a
 * plain marker, not the rung number: three of five numbered 1, 2, 4 read as a
 * missing row. The number stays in the screen-reader text.
 */
const PROOF_LEVEL_IDS: readonly SkillVerificationLevel[] = ["self_declared", "community_endorsed", "employer_verified"];
const PROOF_LEVELS = SKILL_LADDER.filter((step) => PROOF_LEVEL_IDS.includes(step.id));

/**
 * Sign-in composition on the light spec: paper page, one white hairline card
 * holding the form, and a quiet explainer of what a passport is and how its
 * labels read. No photographs, counts or testimonials.
 */
/** Explainer copy beside the form. `levelsIntro` takes {count}, the number of skill levels. */
export type SignInProofCopy = Readonly<{ title: string; body: string; levelsIntro: string }>;

export function SignInStage({
  backLabel,
  proofEyebrow,
  proof,
  children,
}: Readonly<{ backLabel: string; proofEyebrow: string; proof: SignInProofCopy; children: ReactNode }>) {
  return (
    <main id="main-content" tabIndex={-1} className="min-h-dvh bg-background text-foreground outline-none">
      <div className="mx-auto w-full max-w-5xl px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between gap-4 py-2 sm:py-3">
          <Link
            href="/"
            className="-ml-2 inline-flex min-h-11 items-center gap-2 rounded-xl px-2 text-sm font-medium text-text-secondary transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
          >
            <ArrowLeft className="size-4" aria-hidden />
            {backLabel}
          </Link>
          <IdentitiLockup size="nav" tone="default" showMark showRule={false} />
        </div>

        <div className="grid items-start gap-8 pt-3 pb-12 sm:pt-8 lg:grid-cols-[minmax(0,26rem)_minmax(0,1fr)] lg:gap-14 lg:pt-16 lg:pb-20">
          <section className="surface-card mx-auto w-full max-w-[26rem] p-5 sm:p-7 lg:mx-0">{children}</section>

          <aside
            aria-labelledby="sign-in-proof-heading"
            className="mx-auto w-full max-w-[26rem] lg:mx-0 lg:max-w-xl lg:pt-7"
          >
            <p className={MASTHEAD_EYEBROW}>{proofEyebrow}</p>
            <h2 id="sign-in-proof-heading" className="type-section mt-1.5 text-foreground">
              {proof.title}
            </h2>
            <p className="mt-2 text-[15px] leading-6 text-text-secondary">{proof.body}</p>

            <p className="mt-5 text-[13px] font-medium text-muted-foreground">
              {formatMessage(proof.levelsIntro, { count: SKILL_LADDER.length })}
            </p>
            <ul className="mt-2 divide-y divide-border border-y border-border">
              {PROOF_LEVELS.map((level) => (
                <li key={level.id} className="flex gap-3.5 py-3">
                  <span
                    aria-hidden
                    className="mt-0.5 grid size-6 shrink-0 place-items-center rounded-full border border-border bg-white"
                  >
                    <span className="size-1.5 rounded-full bg-brand" />
                  </span>
                  <div className="min-w-0">
                    <p className="type-card text-foreground">
                      {level.label}
                      <span className="sr-only">
                        {" "}
                        (level {level.rank} of {SKILL_LADDER.length})
                      </span>
                    </p>
                    <p className="mt-0.5 text-sm leading-6 text-text-secondary">{level.help}</p>
                  </div>
                </li>
              ))}
            </ul>

            <Link
              href={TRUST_PATH}
              className="mt-2 inline-flex min-h-11 items-center gap-1.5 rounded-md text-sm font-medium text-brand underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
            >
              {TRUST_TITLE}
              <ArrowRight className="size-4" aria-hidden />
            </Link>
          </aside>
        </div>
      </div>
    </main>
  );
}
