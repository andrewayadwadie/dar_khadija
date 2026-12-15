import type { Variants } from "motion/react";
import { atOnce, easeOut, FADE, REVEAL, RISE } from "./timing";

/** Fade and rise, or only the fade. */
export function rise(reduced: boolean, delay = 0): Variants {
  return reduced
    ? {
        hidden: { opacity: 0 },
        visible: { opacity: 1, y: 0, transition: { duration: FADE, y: atOnce } },
      }
    : {
        hidden: { opacity: 0, y: RISE },
        visible: { opacity: 1, y: 0, transition: { duration: REVEAL, ease: easeOut, delay } },
      };
}
