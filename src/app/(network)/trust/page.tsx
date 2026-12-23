import type { CSSProperties, ReactNode } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, BadgeCheck, Ban, EyeOff, FileLock2, Flag, FlaskConical } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { PeopleDirectoryCta, PeopleDirectoryStartLink } from "@/features/identiti/people-directory-toolbar";
import { entityMetadata } from "@/lib/domain/seo";
import { JsonLd } from "@/lib/seo/json-ld";
import {
  CREDENTIAL_STATES,
  DEMONSTRATION,
  DOCUMENTS_HREF,
  FAQS,
  GET_VERIFIED_LEAD,
  NEVER_DOES,
  OPERATOR_NAME,
  PASSPORT_CHECKS,
  PRIVACY_POINTS,
  REPORTING,
  SKILL_LADDER,
  TRUST_DESCRIPTION,
  TRUST_PATH,
  TRUST_SECTIONS,
  TRUST_TITLE,
  VERIFY_STEPS,
  recordRules,
  trustFaqJsonLd,
  type TrustSectionId,
} from "@/lib/trust/content";
import { crewSchemaInstalled } from "@/lib/data/crew";
import { workConfirmationsLive } from "@/lib/data/work-confirmations";
import { cn } from "@/lib/utils";

export const metadata: Metadata = entityMetadata({
  title: TRUST_TITLE,
  description: TRUST_DESCRIPTION,
  path: TRUST_PATH,
  type: "article",
});

/** Rung accents, weakest to strongest: neutral, then brand, then the verify green. */
const RUNG_BAR = ["bg-border-strong", "bg-brand/45", "bg-brand", "bg-verify/70", "bg-verify"] as const;
const RUNG_BADGE = ["muted", "outline", "primary", "verify", "verify"] as const;

const FOCUS = "rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2";

const STEP_LINK = "inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-brand underline-offset-4 hover:underline sm:min-h-9";

function TrustSection({
  id,
  eyebrow,
  title,
  lead,
  children,
}: Readonly<{ id: TrustSectionId; eyebrow: string; title: string; lead?: string; children: ReactNode }>) {
  return (
    <section id={id} aria-labelledby={`${id}-heading`} className="scroll-mt-24 border-t border-border pt-10 sm:pt-14">
      <div className="max-w-2xl">
        <p className="type-micro text-brand">{eyebrow}</p>
        <h2 id={`${id}-heading`} className="type-display mt-2 text-[1.6rem] text-ink sm:text-[2rem]">
          {title}
        </h2>
        {lead ? <p className="mt-3 text-[15px] leading-7 text-text-secondary sm:text-base sm:leading-7">{lead}</p> : null}
      </div>
      <div className="mt-6 sm:mt-8">{children}</div>
    </section>
  );
}

function Fact({ term, children }: Readonly<{ term: string; children: ReactNode }>) {
  return (
    <div>
      <dt className="type-micro">{term}</dt>
      <dd className="mt-1 text-sm leading-6 text-text-secondary">{children}</dd>
    </div>
  );
}

export default async function TrustPage() {
  // Work confirmations by link add one record rule; off or not migrated, the list is RECORD_RULES as before.
  // Once the crew migration is applied, an employer can confirm a role, so the work history rule says who.
  const [peer, employer] = await Promise.all([workConfirmationsLive(), crewSchemaInstalled()]);
  const rules = recordRules(peer, employer);
  return (
    <article className="mx-auto w-full max-w-[1080px] pb-12 sm:pb-20">
      <JsonLd data={trustFaqJsonLd()} />

      <header className="pt-2 pb-8 sm:pt-6 sm:pb-12">
        <p className="type-micro text-brand">Trust on IDENTITI</p>
        <h1 className="type-display mt-3 max-w-3xl text-[2.1rem] text-ink sm:text-[3.25rem]">{TRUST_TITLE}</h1>
        <p className="mt-4 max-w-2xl text-base leading-7 text-text-secondary sm:text-lg sm:leading-8">
          Every claim on a passport carries a label that says where it came from. This page explains each label in the exact words you will
          see in the product: what it means, what it does not mean, and who is able to grant it.
        </p>
        <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-3">
          {/* The shared primary button (passportStartLink): "Build your passport" until the viewer has one, then "Open your passport". */}
          <PeopleDirectoryCta className="px-5 font-semibold" />
          <a
            href="#get-verified"
            className={cn("inline-flex min-h-11 items-center text-sm font-semibold text-brand underline-offset-4 hover:underline", FOCUS)}
          >
            How to get verified
          </a>
        </div>

        <nav aria-label="On this page" className="mt-8 sm:mt-10">
          <ul className="flex flex-wrap gap-2">
            {TRUST_SECTIONS.map((section) => (
              <li key={section.id}>
                <a
                  href={`#${section.id}`}
                  className={cn(
                    "inline-flex min-h-11 items-center rounded-full border border-border-strong bg-white px-3.5 text-[13px] font-medium text-text-secondary transition-colors hover:border-brand/40 hover:text-brand sm:min-h-9",
                    "outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2",
                  )}
                >
                  {section.label}
                </a>
              </li>
            ))}
          </ul>
        </nav>
      </header>

      <div className="space-y-10 sm:space-y-14">
        <TrustSection
          id="ladder"
          eyebrow="Evidence levels"
          title="Five levels, from a claim to checked work"
          lead="Each skill on a passport sits on one rung. A skill starts at the bottom and never moves up on its owner's say-so. The order below is the one passports use when they group skills by strength of evidence."
        >
          {/* Switches to the five-column staircase on its own width (56rem), not the viewport, so shell rails cannot squeeze a column below its longest label. */}
          <div className="@container">
            <ol aria-label="Skill evidence levels, weakest to strongest" className="grid gap-2.5 @4xl:grid-cols-5 @4xl:items-end @4xl:gap-3">
              {SKILL_LADDER.map((step, index) => (
                <li
                  key={step.id}
                  style={{ "--rise": index } as CSSProperties}
                  className="relative flex overflow-hidden rounded-xl border border-border bg-white @4xl:min-h-[calc(8.5rem+var(--rise)*2.25rem)] @4xl:flex-col"
                >
                  <span aria-hidden className={cn("w-1.5 shrink-0 @4xl:h-1.5 @4xl:w-full", RUNG_BAR[index])} />
                  <div className="flex min-w-0 flex-1 items-center gap-3.5 p-3.5 @4xl:flex-col @4xl:items-start @4xl:justify-between @4xl:gap-3 @4xl:p-4">
                    <span aria-hidden className="type-display w-7 shrink-0 text-[1.75rem] text-ink/25 tabular-nums @4xl:w-auto @4xl:text-[2.25rem]">
                      {step.rank}
                    </span>
                    <div className="min-w-0">
                      <p className="text-[15px] leading-5 font-semibold break-words text-ink">
                        <span className="sr-only">Level {step.rank}: </span>
                        {step.label}
                      </p>
                      <p className="mt-1 text-[13px] leading-5 text-muted-foreground @4xl:hidden">{step.help}</p>
                    </div>
                  </div>
                </li>
              ))}
            </ol>
            <p className="mt-3 hidden text-[13px] text-muted-foreground @4xl:block" aria-hidden>
              Weaker evidence on the left, stronger on the right.
            </p>
          </div>

          <div className="mt-8 divide-y divide-border rounded-xl border border-border bg-white">
            {SKILL_LADDER.map((step, index) => (
              <div key={step.id} className="grid gap-4 p-4 sm:p-6 md:grid-cols-[13rem_1fr] md:gap-8">
                <div>
                  <Badge variant={RUNG_BADGE[index]}>{step.label}</Badge>
                  <h3 className="type-section mt-2.5 text-ink">
                    Level {step.rank}: {step.label}
                  </h3>
                </div>
                <dl className="grid gap-4 sm:grid-cols-3">
                  <Fact term="What it means">{step.help}</Fact>
                  <Fact term="Who can grant it">{step.grantedBy}</Fact>
                  <Fact term="What it does not mean">{step.notMean}</Fact>
                </dl>
              </div>
            ))}
          </div>
        </TrustSection>

        <TrustSection
          id="badges"
          eyebrow="Passport badges"
          title="What a badge on a passport says"
          lead={`A badge states one checked fact. Checks are recorded by ${OPERATOR_NAME}, which runs the network, and each one needs a written evidence note that says what was checked and against which record.`}
        >
          <ul className="grid gap-3 sm:grid-cols-2 sm:gap-4">
            {PASSPORT_CHECKS.map((check) => (
              <li key={check.kind} className="rounded-xl border border-border bg-white p-4 sm:p-5">
                <h3 className="flex items-center gap-2 text-[15px] font-semibold text-ink">
                  <BadgeCheck className="size-[18px] shrink-0 text-verify" aria-hidden />
                  {check.label}
                </h3>
                <dl className="mt-3 space-y-3">
                  <Fact term="Means">{check.means}</Fact>
                  <Fact term="Does not mean">{check.notMean}</Fact>
                  <Fact term="Granted by">{check.grantedBy}</Fact>
                </dl>
              </li>
            ))}
          </ul>
        </TrustSection>

        <TrustSection
          id="records"
          eyebrow="Record labels"
          title="Labels on roles, photos, projects and organisations"
          lead="Individual records carry their own labels, so one verified item never lends its weight to the rest of a page."
        >
          <div className="divide-y divide-border rounded-xl border border-border bg-white">
            {rules.map((rule) => (
              <div key={rule.id} className="grid gap-3 p-4 sm:p-6 md:grid-cols-[13rem_1fr] md:gap-8">
                <div>
                  <h3 className="type-section text-ink">{rule.title}</h3>
                  <ul aria-label={`Labels used for ${rule.title.toLowerCase()}`} className="mt-2.5 flex flex-wrap gap-1.5">
                    {rule.labels.map((label) => (
                      <li key={label}>
                        <Badge variant="outline">{label}</Badge>
                      </li>
                    ))}
                  </ul>
                </div>
                <dl className="grid gap-4 sm:grid-cols-2">
                  <Fact term="How it works">{rule.body}</Fact>
                  <Fact term="Who can grant it">{rule.grantedBy}</Fact>
                </dl>
              </div>
            ))}
          </div>

          <div className="mt-6 rounded-xl border border-border bg-white p-4 sm:p-6">
            <h3 className="type-section text-ink">Credential states</h3>
            <p className="mt-1.5 max-w-2xl text-sm leading-6 text-text-secondary">
              A credential on a passport shows one of these states. The file behind it is never public.
            </p>
            <dl className="mt-4 grid gap-x-8 gap-y-3 sm:grid-cols-2">
              {CREDENTIAL_STATES.map((state) => (
                <div key={state.id} className="flex items-start gap-3">
                  <dt className="w-28 shrink-0 pt-0.5">
                    <Badge variant={state.id === "verified" ? "verify" : "muted"}>{state.label}</Badge>
                  </dt>
                  <dd className="text-sm leading-6 text-text-secondary">{state.note}</dd>
                </div>
              ))}
            </dl>
          </div>
        </TrustSection>

        <TrustSection
          id="get-verified"
          eyebrow="Get verified"
          title="How to move your passport up"
          lead={GET_VERIFIED_LEAD}
        >
          <ol className="grid gap-3 sm:grid-cols-2 sm:gap-4">
            {VERIFY_STEPS.map((step, index) => (
              <li key={step.id} className="flex flex-col rounded-xl border border-border bg-white p-4 sm:p-5">
                <span aria-hidden className="type-display text-[1.75rem] text-brand tabular-nums">
                  {String(index + 1).padStart(2, "0")}
                </span>
                <h3 className="type-section mt-1.5 text-ink">
                  <span className="sr-only">Step {index + 1}: </span>
                  {step.title}
                </h3>
                <p className="mt-2 text-sm leading-6 text-text-secondary">{step.body}</p>
                {step.href && step.cta ? (
                  <p className="mt-auto pt-3.5">
                    {step.id === "build" ? (
                      // The hero button's own link and label (passportStartLink): a visitor reads "Build your passport" here too.
                      <PeopleDirectoryStartLink className={cn(STEP_LINK, FOCUS)}>
                        <ArrowRight className="size-4" aria-hidden />
                      </PeopleDirectoryStartLink>
                    ) : (
                      <Link href={step.href} className={cn(STEP_LINK, FOCUS)}>
                        {step.cta}
                        <ArrowRight className="size-4" aria-hidden />
                      </Link>
                    )}
                  </p>
                ) : null}
              </li>
            ))}
          </ol>
          <p className="mt-4 max-w-2xl text-[13px] leading-6 text-muted-foreground">
            Your passport and document vault need you to be signed in. Files in{" "}
            <Link href={DOCUMENTS_HREF} className={cn("font-medium text-brand underline underline-offset-2", FOCUS)}>
              your document vault
            </Link>{" "}
            are visible only to you.
          </p>
        </TrustSection>

        <TrustSection
          id="demonstration"
          eyebrow="Demonstration data"
          title="Sample records are labelled as samples"
          lead={DEMONSTRATION.lead}
        >
          <div className="rounded-xl border border-border bg-white p-4 sm:p-6">
            <p className="flex items-center gap-2 text-sm font-medium text-ink">
              <FlaskConical className="size-[18px] shrink-0 text-muted-foreground" aria-hidden />
              The label looks like this: <Badge variant="demo">{DEMONSTRATION.label}</Badge>
            </p>
            <p className="mt-2 text-sm leading-6 text-text-secondary">Its note reads: “{DEMONSTRATION.description}”</p>
            <ul className="mt-4 grid list-disc gap-x-8 gap-y-2 pl-5 text-sm leading-6 text-text-secondary marker:text-border-strong sm:grid-cols-2">
              {DEMONSTRATION.points.map((point) => (
                <li key={point}>{point}</li>
              ))}
            </ul>
          </div>
        </TrustSection>

        <TrustSection
          id="privacy"
          eyebrow="Privacy"
          title="What stays private while you build trust"
          lead="Verification should not cost you your privacy. These rules are enforced in the database, not only hidden in the interface."
        >
          <ul className="grid gap-x-10 gap-y-6 sm:grid-cols-2">
            {PRIVACY_POINTS.map((point, index) => (
              <li key={point.title} className="flex gap-3">
                {index % 2 === 0 ? (
                  <FileLock2 className="mt-0.5 size-[18px] shrink-0 text-brand" aria-hidden />
                ) : (
                  <EyeOff className="mt-0.5 size-[18px] shrink-0 text-brand" aria-hidden />
                )}
                <div>
                  <h3 className="text-[15px] font-semibold text-ink">{point.title}</h3>
                  <p className="mt-1 text-sm leading-6 text-text-secondary">{point.body}</p>
                </div>
              </li>
            ))}
          </ul>
        </TrustSection>

        <TrustSection
          id="reporting"
          eyebrow="Reporting and moderation"
          title="When something looks wrong"
          lead={`Reports go to ${OPERATOR_NAME}.`}
        >
          <ul className="space-y-3">
            {REPORTING.points.map((point) => (
              <li key={point} className="flex gap-3 text-sm leading-6 text-text-secondary">
                <Flag className="mt-1 size-4 shrink-0 text-brand" aria-hidden />
                <span className="max-w-3xl">{point}</span>
              </li>
            ))}
          </ul>
        </TrustSection>

        <section id="never" aria-labelledby="never-heading" className="scroll-mt-24">
          <div className="ink-wash rounded-2xl px-5 py-9 text-white sm:px-10 sm:py-12">
            <p className="text-[0.6875rem] font-semibold tracking-[0.16em] text-white/75 uppercase">Our limits</p>
            <h2 id="never-heading" className="type-display mt-2 text-[1.6rem] sm:text-[2rem]">
              What IDENTITI never does
            </h2>
            <ul className="mt-7 grid gap-x-10 gap-y-6 sm:grid-cols-2">
              {NEVER_DOES.map((item) => (
                <li key={item.title} className="flex gap-3">
                  <Ban className="mt-0.5 size-[18px] shrink-0 text-white/70" aria-hidden />
                  <div>
                    <h3 className="text-[15px] font-semibold text-white">{item.title}</h3>
                    <p className="mt-1 text-sm leading-6 text-white/80">{item.body}</p>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <TrustSection id="faq" eyebrow="Questions" title="Frequently asked questions">
          <div className="divide-y divide-border rounded-xl border border-border bg-white">
            {FAQS.map((faq) => (
              <details key={faq.id} className="group">
                <summary
                  className={cn(
                    "flex min-h-12 cursor-pointer list-none items-center justify-between gap-4 px-4 py-3.5 text-[15px] font-semibold text-ink sm:px-6 [&::-webkit-details-marker]:hidden",
                    "outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset",
                  )}
                >
                  <h3 className="text-[15px] font-semibold">{faq.question}</h3>
                  <span
                    aria-hidden
                    className="relative size-4 shrink-0 text-muted-foreground before:absolute before:top-1/2 before:left-0 before:h-px before:w-4 before:bg-current after:absolute after:top-0 after:left-1/2 after:h-4 after:w-px after:bg-current after:transition-transform group-open:after:scale-y-0"
                  />
                </summary>
                <p className="max-w-3xl px-4 pb-4 text-sm leading-6 text-text-secondary sm:px-6 sm:pb-5">{faq.answer}</p>
              </details>
            ))}
          </div>
          <p className="mt-6 text-sm leading-6 text-text-secondary">
            Ready to start?{" "}
            {/* The hero button's own link and label (passportStartLink), so the page names its main action once. */}
            <PeopleDirectoryStartLink className={cn("font-semibold text-brand underline underline-offset-2", FOCUS)} />{" "}
            or add files to{" "}
            <Link href={DOCUMENTS_HREF} className={cn("font-semibold text-brand underline underline-offset-2", FOCUS)}>
              your document vault
            </Link>
            .
          </p>
        </TrustSection>
      </div>
    </article>
  );
}
