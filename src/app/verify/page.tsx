import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { QrCode } from "lucide-react";
import { GateScanner } from "@/features/verify-gate/gate-scanner";
import { appOrigin } from "@/lib/domain/identiti-routes";
import { siteOrigin } from "@/lib/seo/site";
import { extractPassportHandle, gateResultPath, parseOwnHosts, scanRejectionMessage } from "@/lib/verify-gate/scan";
import { isFeatureEnabled } from "@/lib/features/flags";
import { SURFACE_FLAGS } from "@/lib/features/surfaces";

type PageProps = { searchParams: Promise<{ handle?: string | string[] }> };

/**
 * This site's own origins: the only places a scanned passport link may point.
 * Passport QR codes encode whichever host the passport page was opened on, so
 * a www host, a previous domain or a deployment alias can be listed in
 * IDENTITI_OWN_HOSTS (comma separated). www and the bare domain already match.
 */
async function ownOrigins(): Promise<string[]> {
  const headerList = await headers();
  const host = headerList.get("x-forwarded-host") ?? headerList.get("host");
  return [
    ...new Set([
      siteOrigin(),
      appOrigin(),
      ...(host ? [`https://${host}`] : []),
      ...parseOwnHosts(process.env.IDENTITI_OWN_HOSTS),
    ]),
  ];
}

export default async function VerifyGatePage({ searchParams }: PageProps) {
  if (!(await isFeatureEnabled(SURFACE_FLAGS.gateCheck))) notFound();
  const [query, origins] = await Promise.all([searchParams, ownOrigins()]);
  const typed = Array.isArray(query.handle) ? query.handle[0] : query.handle;

  // The handle form is a plain GET form, so it works before (or without) JavaScript.
  let typedError: string | null = null;
  if (typed !== undefined) {
    const result = extractPassportHandle(typed, origins);
    if (result.ok) redirect(gateResultPath(result.handle));
    typedError = scanRejectionMessage(result.reason, "typed");
  }

  return (
    <div className="group/gate flex flex-1 flex-col pb-[max(1.25rem,env(safe-area-inset-bottom))]">
      <h1 className="type-display text-[2.125rem] text-ink">Check a passport</h1>
      <p className="mt-2 text-lg leading-7 text-[#1f2937]">
        Scan the QR code on a worker&apos;s IDENTITI passport to see what is verified on it.
      </p>

      {/* On a phone the actions sit at the bottom of the screen, within reach of one thumb. Wider screens keep them under the intro.
          The mark takes whatever room is left between them, down to none on a short screen or with the camera open.
          Where this browser cannot scan (GateScanner marks itself data-scan-unsupported) there is no mark: the note
          and the handle field sit under the intro. */}
      <div
        aria-hidden
        className="flex min-h-0 flex-1 basis-0 items-center justify-center overflow-hidden group-has-[[data-scan-unsupported]]/gate:hidden sm:hidden"
      >
        <QrCode className="h-3/5 max-h-36 w-auto text-ink/15" strokeWidth={1} />
      </div>
      <div className="pt-6 sm:pt-8">
        <GateScanner allowedOrigins={origins} />

        <form action="/verify" method="get" className="mt-6 border-t-2 border-ink/10 pt-5" noValidate>
          <label htmlFor="gate-handle" className="block text-base font-semibold text-ink">
            Or type the passport handle
          </label>
          <p id="gate-handle-hint" className="mt-0.5 text-sm leading-5 text-[#374151]">
            {/* The example handle never breaks at its hyphen, so it reads as the one thing to type. */}
            The name after /passport/ in the link, for example{" "}
            <span className="whitespace-nowrap font-medium text-ink">ravi-kumar</span>.
          </p>
          <div className="mt-2 flex gap-2">
            <input
              id="gate-handle"
              name="handle"
              type="text"
              required
              maxLength={200}
              defaultValue={typedError && typed ? typed.slice(0, 200) : undefined}
              autoCapitalize="none"
              autoCorrect="off"
              autoComplete="off"
              spellCheck={false}
              enterKeyHint="go"
              aria-describedby={typedError ? "gate-handle-error gate-handle-hint" : "gate-handle-hint"}
              aria-invalid={typedError ? true : undefined}
              className="h-14 min-w-0 flex-1 rounded-2xl border-2 border-ink bg-white px-4 text-lg font-medium text-ink outline-none placeholder:text-[#6b7280] focus-visible:ring-4 focus-visible:ring-ring/50 aria-[invalid=true]:border-destructive"
              placeholder="handle"
            />
            <button
              type="submit"
              className="pressable h-14 shrink-0 rounded-2xl border-2 border-ink bg-ink px-6 text-lg font-semibold text-white outline-none hover:bg-ink-soft focus-visible:ring-4 focus-visible:ring-ring/60 focus-visible:ring-offset-2"
            >
              Check
            </button>
          </div>
          {typedError ? (
            <p
              id="gate-handle-error"
              role="alert"
              className="mt-2 rounded-xl border-2 border-destructive bg-[#fdecef] px-4 py-3 text-base font-semibold leading-6 text-[#8f0d2d]"
            >
              {typedError}
            </p>
          ) : null}
        </form>

        <p className="mt-5 text-sm leading-5 text-[#374151]">
          Shows only what the person has made public. Codes that are not IDENTITI passports are never opened.
        </p>
      </div>
    </div>
  );
}
