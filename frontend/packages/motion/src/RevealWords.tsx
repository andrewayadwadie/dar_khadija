"use client";

import { type Variants } from "motion/react";
import * as m from "motion/react-m";
import { Animated } from "./Animated";
import { isSpace, type RevealTextProps, splitWords, textElements } from "./text";
import { atOnce, easeOut, FADE, WORD, WORD_GAP } from "./timing";
import { useReducedMotionSafe } from "./use-reduced-motion-safe";
import { useRevealed } from "./use-reveal";

const moving: Variants = {
  hidden: { opacity: 0, filter: "blur(4px)" },
  visible: (word: number) => ({
    opacity: 1,
    filter: "blur(0px)",
    transitionEnd: { filter: "none" },
    transition: { duration: WORD, ease: easeOut, delay: word * WORD_GAP },
  }),
};
const fading: Variants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    filter: "blur(0px)",
    transitionEnd: { filter: "none" },
    transition: { duration: FADE, filter: atOnce },
  },
};

/** A title that appears word by word. */
export function RevealWords({ as = "span", children, ...rest }: RevealTextProps) {
  const reduced = useReducedMotionSafe();
  const [ref, revealed] = useRevealed<HTMLHeadingElement>();
  const Element = textElements[as] as typeof m.h2;

  return (
    <Animated>
      <Element {...rest} ref={ref} initial="hidden" animate={revealed ? "visible" : "hidden"}>
        {splitWords(children).map((part, index) =>
          isSpace(part) ? (
            part
          ) : (
            // Every second part is a space.
            <m.span key={index} data-reveal custom={index / 2} variants={reduced ? fading : moving}>
              {part}
            </m.span>
          ),
        )}
      </Element>
    </Animated>
  );
}
