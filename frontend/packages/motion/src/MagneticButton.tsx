"use client";

import { useSpring } from "motion/react";
import * as m from "motion/react-m";
import type { PointerEvent, ReactNode } from "react";
import { Animated } from "./Animated";
import { useReducedMotionSafe } from "./use-reduced-motion-safe";

const PULL = 0.25;
const spring = { stiffness: 250, damping: 20 };

/** Wrap it around a button: the button leans towards the mouse. */
export function MagneticButton({ children }: { children: ReactNode }) {
  const reduced = useReducedMotionSafe();
  const x = useSpring(0, spring);
  const y = useSpring(0, spring);

  function lean(event: PointerEvent<HTMLElement>) {
    if (reduced || event.pointerType !== "mouse") return;
    const box = event.currentTarget.getBoundingClientRect();
    // The box moves with the button, so its own lean is taken off again.
    x.set((event.clientX - box.x - box.width / 2 + x.get()) * PULL);
    y.set((event.clientY - box.y - box.height / 2 + y.get()) * PULL);
  }

  return (
    <Animated>
      <m.span
        className="inline-block"
        style={{ x, y }}
        onPointerMove={lean}
        onPointerLeave={() => {
          x.set(0);
          y.set(0);
        }}
      >
        {children}
      </m.span>
    </Animated>
  );
}
