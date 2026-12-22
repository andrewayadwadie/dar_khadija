"use client";

import * as m from "motion/react-m";
import type { ReactNode } from "react";
import { Animated } from "./Animated";
import { rise } from "./rise";
import { useReducedMotionSafe } from "./use-reduced-motion-safe";
import { useRevealed } from "./use-reveal";

const elements = {
  div: m.div,
  section: m.section,
  article: m.article,
  li: m.li,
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
  const Element = elements[as] as typeof m.div;

  return (
    <Animated>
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
    </Animated>
  );
}
