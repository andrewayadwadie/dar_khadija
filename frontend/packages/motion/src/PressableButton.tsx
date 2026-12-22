"use client";

import { type HTMLMotionProps } from "motion/react";
import * as m from "motion/react-m";
import type { ReactNode } from "react";
import { Animated } from "./Animated";
import { PRESS } from "./timing";
import { useReducedMotionSafe } from "./use-reduced-motion-safe";

export interface PressableButtonProps extends Omit<HTMLMotionProps<"button">, "children"> {
  /** Moves a little in the reading direction on hover. */
  iconEnd?: ReactNode;
  children: ReactNode;
}

/** For a button with its own look. The Button in packages/ui already answers the same way. */
export function PressableButton({
  iconEnd,
  className = "",
  type = "button",
  children,
  ...rest
}: PressableButtonProps) {
  const reduced = useReducedMotionSafe();

  return (
    <Animated>
      <m.button
        {...rest}
        type={type}
        whileTap={reduced ? { opacity: 0.8 } : { scale: 0.97 }}
        transition={{ duration: PRESS }}
        className={`group/press inline-flex items-center gap-2 ${className}`}
      >
        {children}
        {iconEnd && (
          <span className="transition-[translate] duration-fast motion-safe:group-hover/press:translate-x-1 motion-safe:rtl:group-hover/press:-translate-x-1">
            {iconEnd}
          </span>
        )}
      </m.button>
    </Animated>
  );
}
