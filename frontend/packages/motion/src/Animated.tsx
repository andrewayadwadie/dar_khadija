"use client";

import { domAnimation, LazyMotion } from "motion/react";
import type { ReactNode } from "react";

/**
 * What the `m` elements inside need to move: animations, variants and press or hover, without layout
 * and drag, which no shared part uses and which every page would pay for. Each part wraps itself, so
 * pages need no provider.
 */
export function Animated({ children }: { children: ReactNode }) {
  return (
    <LazyMotion features={domAnimation} strict>
      {children}
    </LazyMotion>
  );
}
