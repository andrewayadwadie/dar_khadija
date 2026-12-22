"use client";

import { stagger } from "motion/react";
import * as m from "motion/react-m";
import type { ReactNode } from "react";
import { Animated } from "./Animated";
import { rise } from "./rise";
import { STAGGER } from "./timing";
import { useReducedMotionSafe } from "./use-reduced-motion-safe";
import { useRevealed } from "./use-reveal";

const lists = { div: m.div, ul: m.ul, ol: m.ol };
const items = { div: m.div, li: m.li };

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
  const Element = lists[as] as typeof m.div;

  return (
    <Animated>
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
    </Animated>
  );
}

export interface StaggerItemProps {
  as?: keyof typeof items;
  className?: string;
  children: ReactNode;
}

export function StaggerItem({ as = "div", className, children }: StaggerItemProps) {
  const Element = items[as] as typeof m.div;

  return (
    <Animated>
      <Element data-reveal className={className} variants={rise(useReducedMotionSafe())}>
        {children}
      </Element>
    </Animated>
  );
}
