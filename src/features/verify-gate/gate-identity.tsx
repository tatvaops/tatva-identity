"use client";

import { useCallback, useState } from "react";

/**
 * Who the passport belongs to: photo (or monogram), name and trade.
 *
 * A client component only so the photo can fall back: when the image is
 * missing or fails to load, the monogram shows and the hint stops telling the
 * guard to compare a photo that is not there. The photo has real alt text,
 * because comparing it with the person is the point of this screen.
 */
export function GateIdentity({
  fullName,
  role,
  photoUrl,
  initials,
  hue,
}: Readonly<{
  fullName: string;
  role: string | null;
  /** Public URL of the passport photo, or null when none is set. */
  photoUrl: string | null;
  initials: string;
  hue: number;
}>) {
  const [failed, setFailed] = useState(false);
  // An image that failed before hydration never fires onError again.
  const checkLoaded = useCallback((img: HTMLImageElement | null) => {
    if (img && img.complete && img.naturalWidth === 0) setFailed(true);
  }, []);
  const showPhoto = Boolean(photoUrl) && !failed;

  return (
    <header className="flex items-center gap-4">
      <div
        className="relative flex size-28 shrink-0 items-center justify-center overflow-hidden rounded-2xl text-4xl font-semibold text-white ring-2 ring-ink"
        style={{ background: `hsl(${hue} 42% 38%)` }}
      >
        <span aria-hidden>{initials}</span>
        {showPhoto && photoUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            ref={checkLoaded}
            src={photoUrl}
            alt={`Photo of ${fullName}`}
            width={112}
            height={112}
            referrerPolicy="no-referrer"
            onError={() => setFailed(true)}
            className="absolute inset-0 h-full w-full object-cover"
          />
        ) : null}
      </div>
      <div className="min-w-0">
        <p className="text-xs font-bold uppercase tracking-[0.16em] text-[#374151]">Gate check</p>
        <h1 id="gate-name" className="type-display mt-1 break-words text-[1.875rem] text-ink">
          {fullName}
        </h1>
        {role ? <p className="mt-1 break-words text-base font-medium leading-6 text-[#1f2937]">{role}</p> : null}
        <p className="mt-1 text-sm leading-5 text-[#374151]">
          {showPhoto
            ? "Compare this photo with the person in front of you."
            : photoUrl
              ? "The passport photo could not be loaded. Ask for photo ID."
              : "No photo on this passport."}
        </p>
      </div>
    </header>
  );
}
