"use client";

import { motion } from "motion/react";
import type { ReactNode } from "react";
import { rise } from "./rise";
import { useReducedMotionSafe } from "./use-reduced-motion-safe";
import { useRevealed } from "./use-reveal";

const elements = {
  div: motion.div,
  section: motion.section,
  article: motion.article,
  li: motion.li,
};

export interface RevealProps {
  as?: keyof typeof elements;
  /** Seconds. */
  delay?: number;
  id?: string;
  className?: string;
  children: ReactNode;
}

/** Fades in and rises the first time it comes into view. Not for what is on screen at first. */
export function Reveal({ as = "div", delay, children, ...rest }: RevealProps) {
  const reduced = useReducedMotionSafe();
  const [ref, revealed] = useRevealed<HTMLDivElement>();
  const Element = elements[as] as typeof motion.div;

  return (
    <Element
      {...rest}
      ref={ref}
      data-reveal
      variants={rise(reduced, delay)}
      initial="hidden"
      animate={revealed ? "visible" : "hidden"}
    >
      {children}
    </Element>
  );
}
