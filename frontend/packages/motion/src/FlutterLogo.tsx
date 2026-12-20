"use client";

import { type ReactNode, useEffect, useRef, useState } from "react";
import { useReducedMotionSafe } from "./use-reduced-motion-safe";

/**
 * The logo mark floats like a butterfly in a 4-second loop of CSS (styles.css). The loop rests
 * while it is off screen, and there is none for visitors who asked for less movement.
 */
export function FlutterLogo({
  className = "",
  children,
}: {
  className?: string;
  children: ReactNode;
}) {
  const reduced = useReducedMotionSafe();
  const ref = useRef<HTMLDivElement>(null);
  const [onScreen, setOnScreen] = useState(false);

  useEffect(() => {
    if (!ref.current) return;
    const observer = new IntersectionObserver((entries) =>
      setOnScreen(entries.some(({ isIntersecting }) => isIntersecting)),
    );
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, []);

  return (
    <div
      ref={ref}
      className={className}
      data-flutter={reduced ? undefined : onScreen ? "running" : "paused"}
    >
      {children}
    </div>
  );
}
