import { AlertTriangle, ArrowRight, CheckCircle2, CircleDashed, ShieldAlert, XCircle } from "lucide-react";
import { DEMO_DESCRIPTION } from "@/lib/domain/demo";
import { hueFromId, initialsFromName } from "@/lib/domain/passport-strength";
import { publicMediaUrl } from "@/lib/media/public-url";
import { employerBasisLabel, type GateCheck, type GateTone } from "@/lib/verify-gate/checklist";
import type { GateSubject } from "@/lib/verify-gate/load";
import { GatePrimaryLink, GateSecondaryLink } from "@/features/verify-gate/gate-chrome";
import { GateIdentity } from "@/features/verify-gate/gate-identity";

/** Icon + text + colour: state is never carried by colour alone. */
const TONE: Record<GateTone, { icon: typeof CheckCircle2; text: string; ring: string }> = {
  ok: { icon: CheckCircle2, text: "text-[#0a5c40]", ring: "border-[#0a5c40]" },
  warn: { icon: AlertTriangle, text: "text-[#8a3d05]", ring: "border-[#8a3d05]" },
  fail: { icon: XCircle, text: "text-[#8f0d2d]", ring: "border-[#8f0d2d]" },
  neutral: { icon: CircleDashed, text: "text-[#374151]", ring: "border-[#6b7280]" },
};

const SUMMARY_TONE: Record<GateSubject["summary"]["tone"], string> = {
  all: "border-[#0a5c40] bg-[#e6f5ee] text-[#06402c]",
  some: "border-[#8a3d05] bg-[#fdf1e1] text-[#5f2a03]",
  none: "border-ink bg-[#f3f4f6] text-ink",
};

const SCREEN_READER_STATE: Record<GateTone, string> = {
  ok: "Verified",
  warn: "Verified, needs attention",
  fail: "Not valid",
  neutral: "Not verified",
};

function CheckRow({ check }: Readonly<{ check: GateCheck }>) {
  const tone = TONE[check.tone];
  const Icon = tone.icon;
  return (
    <li className={`flex items-start gap-3 rounded-xl border-2 bg-white px-3.5 py-3 ${tone.ring}`}>
      <Icon className={`mt-0.5 size-7 shrink-0 ${tone.text}`} strokeWidth={2.25} aria-hidden />
      <div className="min-w-0 flex-1">
        <p className="break-words text-[0.9375rem] font-semibold leading-5 text-[#1f2937]">{check.label}</p>
        <p className={`break-words text-lg font-bold leading-6 ${tone.text}`}>
          <span className="sr-only">{SCREEN_READER_STATE[check.tone]}: </span>
          {check.status}
        </p>
        {check.detail ? <p className="mt-0.5 break-words text-sm leading-5 text-[#374151]">{check.detail}</p> : null}
      </div>
    </li>
  );
}

export function GateResult({ subject }: Readonly<{ subject: GateSubject }>) {
  const { summary } = subject;
  const core = subject.checks.filter((check) => check.kind !== "credential");
  const credentials = subject.checks.filter((check) => check.kind === "credential");

  return (
    <article className="flex flex-1 flex-col" aria-labelledby="gate-name">
      {subject.isDemo ? (
        <p
          role="note"
          className="mb-4 rounded-xl border-2 border-amber-700 bg-amber-50 px-4 py-3 text-base font-semibold leading-6 text-amber-950"
        >
          <span className="block text-xs font-bold uppercase tracking-[0.16em]">Demonstration</span>
          {DEMO_DESCRIPTION}
        </p>
      ) : null}

      <GateIdentity
        fullName={subject.fullName}
        role={subject.role}
        photoUrl={publicMediaUrl(subject.avatarPath)}
        initials={initialsFromName(subject.fullName)}
        hue={hueFromId(subject.id)}
      />

      {subject.employer ? (
        <dl className="mt-4 rounded-xl border-2 border-ink/15 bg-white px-4 py-3">
          <dt className="text-xs font-bold uppercase tracking-[0.16em] text-[#374151]">Current employer on passport</dt>
          <dd className="mt-1 break-words text-lg font-semibold leading-6 text-ink">{subject.employer.name}</dd>
          <dd className="mt-0.5 break-words text-sm leading-5 text-[#374151]">
            {/* The profile-only fallback has no role, so nothing is said about one. */}
            {[subject.employer.role, employerBasisLabel(subject.employer.basis)].filter(Boolean).join(" · ")}
          </dd>
        </dl>
      ) : null}

      <p
        className={`mt-4 rounded-xl border-2 px-4 py-3.5 text-[1.625rem] font-bold leading-8 tabular-nums ${SUMMARY_TONE[summary.tone]}`}
      >
        {summary.headline}
        <span className="mt-1 block text-sm font-medium leading-5">
          A count of the checks listed below. It is not a score and not an entry decision.
        </span>
      </p>

      <section aria-labelledby="gate-checks-heading" className="mt-5">
        <h2 id="gate-checks-heading" className="text-xs font-bold uppercase tracking-[0.16em] text-[#374151]">
          Passport checks
        </h2>
        <ul className="mt-2 space-y-2">
          {core.map((check) => (
            <CheckRow key={check.id} check={check} />
          ))}
        </ul>
      </section>

      <section aria-labelledby="gate-credentials-heading" className="mt-5">
        <h2 id="gate-credentials-heading" className="text-xs font-bold uppercase tracking-[0.16em] text-[#374151]">
          Public credentials
        </h2>
        {credentials.length === 0 ? (
          <p className="mt-2 rounded-xl border-2 border-ink/15 bg-white px-4 py-3 text-base leading-6 text-[#1f2937]">
            No public credentials on this passport.
          </p>
        ) : (
          <ul className="mt-2 space-y-2">
            {credentials.map((check) => (
              <CheckRow key={check.id} check={check} />
            ))}
          </ul>
        )}
      </section>

      <aside aria-labelledby="gate-limits-heading" className="mt-5 rounded-xl border-2 border-ink bg-ink px-4 py-4 text-white">
        <h2 id="gate-limits-heading" className="flex items-center gap-2 text-lg font-bold leading-6">
          <ShieldAlert className="size-6 shrink-0" aria-hidden />
          What this does not prove
        </h2>
        <ul className="mt-2 list-disc space-y-1.5 pl-5 text-[0.9375rem] leading-6 text-white/95">
          <li>That the person in front of you is the passport holder. Compare the photo and ask for ID if your site requires it.</li>
          <li>Permission to enter this site, a site induction, a work permit or medical fitness.</li>
          <li>That the person still works for the employer shown, or which employer the employment mark refers to.</li>
          <li>That self-declared items are true. Only items marked verified were checked on IDENTITI.</li>
          <li>The original certificate. Credential files are private and are not shown here.</li>
        </ul>
        <p className="mt-2 text-[0.9375rem] leading-6 text-white/95">
          This screen does not record entry or attendance. Follow your site&apos;s own gate rules.
        </p>
      </aside>

      <p className="mt-4 text-base font-semibold leading-6 text-ink">
        Checked at <time dateTime={subject.checkedAtIso}>{subject.checkedAt}</time>
      </p>
      <p className="text-sm leading-5 text-[#374151]">Shows the public passport as it was at that time. Scan again for a fresh check.</p>

      <div className="mt-4">
        <GateSecondaryLink href={`/passport/${encodeURIComponent(subject.handle)}`}>
          View full passport
          <ArrowRight className="size-5" aria-hidden />
        </GateSecondaryLink>
      </div>

      <div className="sticky bottom-0 -mx-4 mt-4 border-t-2 border-ink/10 bg-white px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
        <GatePrimaryLink href="/verify">Scan next passport</GatePrimaryLink>
      </div>
    </article>
  );
}
