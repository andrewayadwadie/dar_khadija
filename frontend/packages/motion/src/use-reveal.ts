"use client";

import { type RefObject, useEffect, useEffectEvent, useRef, useState } from "react";

const AMOUNT = 0.2;
const thresholds = Array.from({ length: 21 }, (_, step) => step / 100);

/**
 * A fifth of the element is in view, or it fills a fifth of the screen. Without the second part
 * something taller than five screens would stay hidden for ever.
 */
function isRevealed({ isIntersecting, intersectionRatio, intersectionRect, rootBounds }: Entry) {
  const screenPart = rootBounds ? intersectionRect.height / rootBounds.height : 0;
  return isIntersecting && (intersectionRatio >= AMOUNT || screenPart >= AMOUNT);
}
type Entry = IntersectionObserverEntry;

/** Calls back once, the first time the element comes into view. */
export function useOnReveal(ref: RefObject<HTMLElement | null>, onReveal: () => void) {
  const reveal = useEffectEvent(onReveal);

  useEffect(() => {
    if (!ref.current) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some(isRevealed)) return;
        observer.disconnect();
        reveal();
      },
      { threshold: thresholds },
    );
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, [ref]);
}

export function useRevealed<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [revealed, setRevealed] = useState(false);
  useOnReveal(ref, () => setRevealed(true));
  return [ref, revealed] as const;
}
