import * as m from "motion/react-m";

export const textElements = {
  h1: m.h1,
  h2: m.h2,
  h3: m.h3,
  p: m.p,
  span: m.span,
};

export interface RevealTextProps {
  as?: keyof typeof textElements;
  id?: string;
  className?: string;
  /** -1 lets a script move the focus to a title. */
  tabIndex?: number;
  /** Plain text: it is split at the spaces, so Arabic letters stay joined. */
  children: string;
}

/**
 * Words and the spaces between them. Each word is drawn as an inline element, never as a block:
 * blocks would put the words of a Latin name in the wrong order inside an Arabic sentence.
 */
export const splitWords = (text: string) => text.split(/(\s+)/).filter(Boolean);
export const isSpace = (part: string) => !part.trim();
