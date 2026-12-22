"use client";

import { useScroll, useTransform } from "motion/react";
import * as m from "motion/react-m";
import type { ReactNode } from "react";
import { Animated } from "./Animated";
import { atOnce, FADE } from "./timing";
import { useReducedMotionSafe } from "./use-reduced-motion-safe";
import { useRevealed } from "./use-reveal";

const SMALL = 0.98;
const CLIP = 6;

export interface SectionTransitionProps {
  id?: string;
  className?: string;
  children: ReactNode;
}

/**
 * Grows and opens over the section before it while she scrolls: give it its own background.
 * Not for the first section of a page, which is already in view.
 */
export function SectionTransition({ children, ...rest }: SectionTransitionProps) {
  const reduced = useReducedMotionSafe();
  const [ref, revealed] = useRevealed<HTMLElement>();
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start end", "start 0.75"] });
  const scale = useTransform(() => (reduced ? 1 : SMALL + (1 - SMALL) * scrollYProgress.get()));
  const clipPath = useTransform(() => {
    const left = 1 - scrollYProgress.get();
    // "none", because a clip of 0 would still cut off shadows and focus rings.
    if (reduced || left <= 0) return "none";
    const radius = `calc(var(--radius-xl) * ${left})`;
    return `inset(${CLIP * left}% 0 0 0 round ${radius} ${radius} 0 0)`;
  });

  return (
    <Animated>
      <m.section
        {...rest}
        ref={ref}
        data-reveal
        style={{ scale, clipPath }}
        initial={false}
        animate={{ opacity: reduced && !revealed ? 0 : 1 }}
        transition={reduced && revealed ? { duration: FADE } : atOnce}
      >
        {children}
      </m.section>
    </Animated>
  );
}
