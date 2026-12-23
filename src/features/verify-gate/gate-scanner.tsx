"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { CameraOff, Loader2, ScanLine } from "lucide-react";
import { extractPassportHandle, gateResultPath, scanRejectionMessage } from "@/lib/verify-gate/scan";

/** Minimal shape of the browser Shape Detection API (not in TypeScript's DOM lib). */
type DetectedCode = { rawValue: string };
type Detector = { detect(source: HTMLVideoElement): Promise<DetectedCode[]> };
type DetectorConstructor = {
  new (options?: { formats?: string[] }): Detector;
  getSupportedFormats?: () => Promise<string[]>;
};

type Phase = "idle" | "starting" | "scanning";
type Notice = { tone: "info" | "error"; text: string };

const SCAN_INTERVAL_MS = 220;

function detectorConstructor(): DetectorConstructor | null {
  if (typeof window === "undefined") return null;
  const candidate = (window as unknown as { BarcodeDetector?: DetectorConstructor }).BarcodeDetector;
  return typeof candidate === "function" ? candidate : null;
}

function canScanHere(): boolean {
  return Boolean(detectorConstructor() && window.isSecureContext && navigator.mediaDevices?.getUserMedia);
}

const subscribeNever = () => () => {};

type PolicyDocument = Document & {
  permissionsPolicy?: { allowsFeature?: (feature: string) => boolean };
  featurePolicy?: { allowsFeature?: (feature: string) => boolean };
};

/**
 * True when this document's own Permissions-Policy header forbids the camera.
 * That is the site's doing, not a choice the guard made in the browser, so it
 * gets its own message. Unknown (API missing) counts as not blocked.
 */
function cameraBlockedByPolicy(): boolean {
  try {
    const doc = document as PolicyDocument;
    const policy = doc.permissionsPolicy ?? doc.featurePolicy;
    return typeof policy?.allowsFeature === "function" ? !policy.allowsFeature("camera") : false;
  } catch {
    return false;
  }
}

const POLICY_BLOCK_MESSAGE =
  "The camera is switched off for this page. Reload the page and try again. If it still does not start, scan with the phone's camera app or type the handle below.";

function cameraErrorMessage(error: unknown): string {
  const name = error instanceof DOMException ? error.name : "";
  if (name === "NotAllowedError" || name === "SecurityError") {
    if (cameraBlockedByPolicy()) return POLICY_BLOCK_MESSAGE;
    return "Camera access is blocked. Allow the camera for this site in your browser settings, or type the handle below.";
  }
  if (name === "NotFoundError" || name === "OverconstrainedError") {
    return "No camera was found on this device. Type the handle below.";
  }
  if (name === "NotReadableError") {
    return "The camera is in use by another app. Close it and try again, or type the handle below.";
  }
  return "The camera could not be started. Type the handle below.";
}

/**
 * Camera QR scanner for the site gate. Uses the browser's own BarcodeDetector,
 * so nothing is uploaded and no library is loaded. A scanned value is never
 * opened: only a handle taken from an IDENTITI passport link on this site is
 * used, and navigation always goes to /verify/<handle>.
 */
export function GateScanner({ allowedOrigins }: Readonly<{ allowedOrigins: readonly string[] }>) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const timerRef = useRef<number | null>(null);
  /** Bumped on every stop, so a camera that opens late is closed again. */
  const sessionRef = useRef(0);
  const lastRejectedRef = useRef<string | null>(null);
  const [phase, setPhase] = useState<Phase>("idle");
  const [notice, setNotice] = useState<Notice | null>(null);
  // null on the server and first paint, so the markup matches before hydration.
  const supported = useSyncExternalStore<boolean | null>(subscribeNever, canScanHere, () => null);

  const stopCamera = useCallback(() => {
    sessionRef.current += 1;
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    const video = videoRef.current;
    if (video) {
      video.pause();
      video.srcObject = null;
    }
  }, []);

  // Release the camera when the screen is left, hidden or put in the background.
  useEffect(() => {
    // Always stop, even while the permission prompt is still open: stopCamera
    // bumps the session, so a stream granted in the background is closed again.
    const release = () => {
      stopCamera();
      setPhase("idle");
    };
    const onHidden = () => {
      if (document.visibilityState === "hidden") release();
    };
    // Restored from the back/forward cache: no camera is running any more.
    const onPageShow = (event: PageTransitionEvent) => {
      if (event.persisted) release();
    };
    document.addEventListener("visibilitychange", onHidden);
    window.addEventListener("pagehide", release);
    window.addEventListener("pageshow", onPageShow);
    return () => {
      document.removeEventListener("visibilitychange", onHidden);
      window.removeEventListener("pagehide", release);
      window.removeEventListener("pageshow", onPageShow);
      stopCamera();
    };
  }, [stopCamera]);

  const handleValue = useCallback(
    (rawValue: string): boolean => {
      const result = extractPassportHandle(rawValue, [...allowedOrigins, window.location.origin]);
      if (!result.ok) {
        if (lastRejectedRef.current !== rawValue) {
          lastRejectedRef.current = rawValue;
          setNotice({ tone: "error", text: scanRejectionMessage(result.reason, "scan") });
        }
        return false;
      }
      stopCamera();
      setPhase("idle");
      setNotice({ tone: "info", text: "Passport code read. Opening the check." });
      // A full document load, like every other gate link: a fresh check each time.
      window.location.assign(gateResultPath(result.handle));
      return true;
    },
    [allowedOrigins, stopCamera],
  );

  const start = useCallback(async () => {
    const Detector = detectorConstructor();
    if (!Detector || !canScanHere()) {
      setNotice({
        tone: "error",
        text: "This browser cannot scan here. Scan the QR with the phone's camera app, or type the handle below.",
      });
      return;
    }
    if (cameraBlockedByPolicy()) {
      setNotice({ tone: "error", text: POLICY_BLOCK_MESSAGE });
      return;
    }
    stopCamera();
    const session = sessionRef.current;
    lastRejectedRef.current = null;
    setNotice(null);
    setPhase("starting");
    try {
      const formats = (await Detector.getSupportedFormats?.()) ?? ["qr_code"];
      if (!formats.includes("qr_code")) throw new DOMException("QR not supported", "NotSupportedError");
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 }, height: { ideal: 720 } },
      });
      if (session !== sessionRef.current) {
        // Stopped or unmounted while the permission prompt was open.
        stream.getTracks().forEach((track) => track.stop());
        return;
      }
      streamRef.current = stream;
      const video = videoRef.current;
      if (!video) {
        stopCamera();
        setPhase("idle");
        return;
      }
      video.srcObject = stream;
      await video.play();
      if (session !== sessionRef.current) return;
      setPhase("scanning");
      const detector = new Detector({ formats: ["qr_code"] });
      const tick = async () => {
        if (session !== sessionRef.current) return;
        try {
          if (video.readyState >= 2) {
            const codes = await detector.detect(video);
            if (session !== sessionRef.current) return;
            for (const code of codes) {
              if (code.rawValue && handleValue(code.rawValue)) return;
            }
          }
        } catch {
          // A frame that cannot be read is skipped; the next one is tried.
        }
        if (session === sessionRef.current) timerRef.current = window.setTimeout(tick, SCAN_INTERVAL_MS);
      };
      timerRef.current = window.setTimeout(tick, SCAN_INTERVAL_MS);
    } catch (error) {
      if (session !== sessionRef.current) return;
      stopCamera();
      setPhase("idle");
      setNotice({
        tone: "error",
        text:
          error instanceof DOMException && error.name === "NotSupportedError"
            ? "This browser cannot read QR codes here. Scan with the phone's camera app, or type the handle below."
            : cameraErrorMessage(error),
      });
    }
  }, [handleValue, stopCamera]);

  const stop = useCallback(() => {
    stopCamera();
    setPhase("idle");
    setNotice(null);
  }, [stopCamera]);

  const active = phase !== "idle";

  // data-scan-unsupported lets the /verify page drop its scan mark where this browser cannot scan.
  return (
    <section aria-labelledby="gate-scan-heading" data-scan-unsupported={supported === false ? "" : undefined}>
      <h2 id="gate-scan-heading" className="sr-only">
        Scan a passport QR code
      </h2>

      <div
        className={
          active
            ? "relative aspect-square w-full overflow-hidden rounded-2xl border-2 border-ink bg-ink"
            : "hidden"
        }
      >
        <video
          ref={videoRef}
          muted
          playsInline
          aria-label="Camera view. Point it at the passport QR code."
          className="h-full w-full object-cover"
        />
        <div aria-hidden className="pointer-events-none absolute inset-[14%] rounded-xl border-[3px] border-white/90" />
        {phase === "starting" ? (
          <p className="absolute inset-0 flex items-center justify-center gap-2 text-base font-semibold text-white">
            <Loader2 className="size-5 animate-spin motion-reduce:animate-none" aria-hidden />
            Starting camera
          </p>
        ) : (
          <p className="absolute inset-x-0 bottom-0 bg-ink/85 px-4 py-3 text-center text-base font-semibold text-white">
            Hold the QR code inside the frame
          </p>
        )}
      </div>

      {active ? (
        <button
          type="button"
          onClick={stop}
          className="pressable mt-3 flex h-14 w-full items-center justify-center gap-2.5 rounded-2xl border-2 border-ink bg-white text-lg font-semibold text-ink outline-none focus-visible:ring-4 focus-visible:ring-ring/50"
        >
          <CameraOff className="size-5" aria-hidden />
          Stop camera
        </button>
      ) : supported === false ? null : (
        // Where this browser cannot scan there is no dead button: the note below and the handle field take over.
        <button
          type="button"
          onClick={start}
          className="pressable flex min-h-24 w-full items-center justify-center gap-3 rounded-2xl bg-brand px-5 text-[1.375rem] font-semibold text-white shadow-[0_2px_0_color-mix(in_srgb,var(--brand)_70%,black)] outline-none hover:bg-brand-hover focus-visible:ring-4 focus-visible:ring-ring/60 focus-visible:ring-offset-2"
        >
          <ScanLine className="size-7" aria-hidden />
          Scan passport QR
        </button>
      )}

      {supported === false && !notice ? (
        <p className="rounded-xl border-2 border-ink/20 bg-white px-4 py-3 text-base leading-6 text-ink">
          This browser cannot scan on this page. Type the handle below, or scan the QR with the phone&apos;s camera
          app and open the link.
        </p>
      ) : null}

      <p
        role="status"
        aria-live="polite"
        className={
          notice
            ? notice.tone === "error"
              ? "mt-3 rounded-xl border-2 border-destructive bg-[#fdecef] px-4 py-3 text-base font-semibold leading-6 text-[#8f0d2d]"
              : "mt-3 rounded-xl border-2 border-ink bg-white px-4 py-3 text-base font-semibold leading-6 text-ink"
            : "sr-only"
        }
      >
        {notice?.text ?? ""}
      </p>
    </section>
  );
}
