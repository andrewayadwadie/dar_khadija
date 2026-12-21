"use client";

import { motion, stagger } from "motion/react";
import type { ReactNode } from "react";
import { rise } from "./rise";
import { STAGGER } from "./timing";
import { useReducedMotionSafe } from "./use-reduced-motion-safe";
import { useRevealed } from "./use-reveal";

const lists = { div: motion.div, ul: motion.ul, ol: motion.ol };
const items = { div: motion.div, li: motion.li };

export interface StaggerProps {
  as?: keyof typeof lists;
  className?: string;
  /** Names a list, such as a grid of products. */
  "aria-label"?: string;
  /** StaggerItem elements; anything else shows at once. */
  children: ReactNode;
}

/** Shows its items one after the other when it comes into view. */
export function Stagger({ as = "div", className, "aria-label": label, children }: StaggerProps) {
  const reduced = useReducedMotionSafe();
  const [ref, revealed] = useRevealed<HTMLDivElement>();
  const Element = lists[as] as typeof motion.div;

  return (
    <Element
      ref={ref}
      className={className}
      aria-label={label}
      variants={{ visible: { transition: { delayChildren: reduced ? 0 : stagger(STAGGER) } } }}
      initial="hidden"
      animate={revealed ? "visible" : "hidden"}
    >
      {children}
    </Element>
  );
}

export interface StaggerItemProps {
  as?: keyof typeof items;
  className?: string;
  children: ReactNode;
}

export function StaggerItem({ as = "div", className, children }: StaggerItemProps) {
  const Element = items[as] as typeof motion.div;

  return (
    <Element data-reveal className={className} variants={rise(useReducedMotionSafe())}>
      {children}
    </Element>
  );
}
