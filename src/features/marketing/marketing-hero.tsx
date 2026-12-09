"use client";

import type { ReactNode } from "react";
import { motion, useReducedMotion } from "framer-motion";

const EASE: [number, number, number, number] = [0.22, 1, 0.36, 1];

export function MarketingHeroSection({
  copy,
  visual,
}: Readonly<{
  copy: ReactNode;
  visual: ReactNode;
}>) {
  const reduce = useReducedMotion();
  const from = reduce ? false : { opacity: 0, y: 14 };
  const animate = reduce ? undefined : { opacity: 1, y: 0 };
  return (
    <section className="marketing-hero relative flex flex-col text-foreground">
      <div className="page-wrap grid items-center gap-7 px-4 py-10 sm:px-6 sm:py-12 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)] lg:gap-10 lg:py-14 lg:min-h-[min(36rem,calc(100dvh-4rem))]">
        <motion.div
          className="min-w-0"
          initial={from}
          animate={animate}
          transition={{ duration: 0.6, ease: EASE }}
        >
          {copy}
        </motion.div>
        <motion.div
          className="min-w-0 lg:justify-self-end"
          initial={from}
          animate={animate}
          transition={{ duration: 0.68, ease: EASE, delay: reduce ? 0 : 0.1 }}
        >
          {visual}
        </motion.div>
      </div>
    </section>
  );
}
