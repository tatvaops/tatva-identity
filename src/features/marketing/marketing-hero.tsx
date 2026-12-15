import type { ReactNode } from "react";

/**
 * First screen of the product. Copy is painted immediately (no entrance fade).
 * From 640px the photograph fills the right half of the viewport. Below that,
 * the photograph is a full-width band under the headline, so a narrow pane
 * never shows an empty field beside the type.
 */
export function MarketingHeroSection({
  copy,
  visual,
}: Readonly<{
  copy: ReactNode;
  visual: ReactNode;
}>) {
  return (
    <section className="grid bg-[#0b1224] text-white sm:min-h-[calc(100svh-3.5rem)] sm:grid-cols-2">
      <div className="flex min-w-0 flex-col justify-center px-5 py-12 sm:px-8 sm:py-14 lg:px-14 lg:py-16">{copy}</div>
      <div className="relative min-h-[68vw] sm:min-h-full">{visual}</div>
    </section>
  );
}
