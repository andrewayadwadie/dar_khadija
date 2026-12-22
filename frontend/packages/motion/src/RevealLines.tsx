"use client";

import * as m from "motion/react-m";
import { useRef, useState } from "react";
import { Animated } from "./Animated";
import { isSpace, type RevealTextProps, splitWords, textElements } from "./text";
import { FADE, LINE, LINE_GAP } from "./timing";
import { useReducedMotionSafe } from "./use-reduced-motion-safe";
import { useOnReveal } from "./use-reveal";

/** Which line each word is on, with the width the text has now. */
function measureLines(text: HTMLElement) {
  const tops = [...text.children].map((word) => (word as HTMLElement).offsetTop);
  const lines = [...new Set(tops)];
  return tops.map((top) => lines.indexOf(top));
}

/** Body text that fades in line by line. */
export function RevealLines({ as = "p", children, ...rest }: RevealTextProps) {
  const reduced = useReducedMotionSafe();
  const ref = useRef<HTMLParagraphElement>(null);
  const [lines, setLines] = useState<number[]>();
  useOnReveal(ref, () => {
    if (ref.current) setLines(measureLines(ref.current));
  });
  const Element = textElements[as] as typeof m.p;

  return (
    <Animated>
      <Element {...rest} ref={ref}>
        {splitWords(children).map((part, index) =>
          isSpace(part) ? (
            part
          ) : (
            <m.span
              key={index}
              data-reveal
              initial={{ opacity: 0 }}
              animate={{ opacity: lines ? 1 : 0 }}
              transition={
                reduced
                  ? { duration: FADE }
                  : { duration: LINE, delay: (lines?.[index / 2] ?? 0) * LINE_GAP }
              }
            >
              {part}
            </m.span>
          ),
        )}
      </Element>
    </Animated>
  );
}
