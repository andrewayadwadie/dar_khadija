"use client";

import { animate } from "@dar-khadija/motion";
import Image from "next/image";
import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";

/**
 * A copy of the product picture that flies into the header bag after an approved add (006 quick add,
 * 007 product page). Callers skip it under reduced motion.
 */
export interface Flight {
  url: string;
  from: DOMRect;
  x: number;
  y: number;
}

/** The flight from a loaded picture to the header bag, or null when either is missing or hidden. */
export function flightFrom(cover: HTMLImageElement | null | undefined): Flight | null {
  const target = document.querySelector<HTMLElement>("[data-cart-target]");
  if (!cover?.currentSrc || !target) return null;
  const from = cover.getBoundingClientRect();
  const to = target.getBoundingClientRect();
  if (!from.width || !to.width) return null;
  const headerTop = target.closest("header")?.getBoundingClientRect().top ?? 0;
  return {
    url: cover.currentSrc,
    from,
    x: to.x + to.width / 2 - (from.x + from.width / 2),
    y: Math.max(to.y, headerTop) + to.height / 2 - (from.y + from.height / 2),
  };
}

export function FlyToBag({ flight, finish }: { flight: Flight; finish: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!ref.current) return;
    const motion = animate(
      ref.current,
      {
        translate: ["0px 0px", `${flight.x}px ${flight.y}px`],
        scale: [1, 0.12],
        opacity: [1, 1, 0],
      },
      { duration: 0.5, ease: "easeInOut", onComplete: finish },
    );
    return () => motion.stop();
  }, [flight, finish]);
  const rtl = document.documentElement.dir === "rtl";
  return createPortal(
    <div
      ref={ref}
      data-cart-flight
      aria-hidden
      className="pointer-events-none fixed z-toast overflow-hidden rounded-md"
      style={{
        insetBlockStart: flight.from.y,
        insetInlineStart: rtl ? window.innerWidth - flight.from.right : flight.from.x,
        width: flight.from.width,
        height: flight.from.height,
      }}
    >
      <Image src={flight.url} alt="" fill unoptimized className="object-cover" />
    </div>,
    document.body,
  );
}
