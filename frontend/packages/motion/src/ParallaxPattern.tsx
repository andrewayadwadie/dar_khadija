"use client";

import { useScroll, useTransform } from "motion/react";
import * as m from "motion/react-m";
import { type ReactNode, useRef } from "react";
import { Animated } from "./Animated";
import { useReducedMotionSafe } from "./use-reduced-motion-safe";

/** docs/03-design-system.md §8: the pattern moves at 0.3 of the scroll. */
const RATE = 0.3;
/** The layer is 1 + RATE times its box, so it moves by RATE of the box: written in its own height. */
const SHIFT = `${(RATE / (1 + RATE)) * 100}%`;

/**
 * A picture that drifts more slowly than the page while she scrolls past its box. Put it in a
 * box with `position: relative` at the top of a page, behind the content. It stays still for
 * visitors who asked for less movement.
 */
export function ParallaxPattern({
  className = "",
  children,
}: {
  className?: string;
  children: ReactNode;
}) {
  const reduced = useReducedMotionSafe();
  const ref = useRef<HTMLDivElement>(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start start", "end start"] });
  const y = useTransform(scrollYProgress, [0, 1], ["0%", reduced ? "0%" : SHIFT]);

  return (
    <Animated>
      <div
        ref={ref}
        aria-hidden="true"
        className={`pointer-events-none absolute inset-0 overflow-hidden ${className}`}
      >
        {/* Starts higher by what it will travel, so its top edge is never seen. */}
        <m.div data-parallax className="absolute inset-x-0 -top-[30%] h-[130%]" style={{ y }}>
          {children}
        </m.div>
      </div>
    </Animated>
  );
}
