/** Timings of docs/03-design-system.md §8, in seconds. */
export const easeOut = [0.22, 1, 0.36, 1] as const;
export const REVEAL = 0.6;
export const RISE = 24;
export const STAGGER = 0.06;
export const WORD = 0.5;
export const WORD_GAP = 0.05;
export const LINE = 0.4;
export const LINE_GAP = 0.08;
export const PRESS = 0.15;
/** What every movement becomes for visitors who asked for less of it. */
export const FADE = 0.15;

/** Applies a value at once. For undoing what the server wrote before it knew the setting. */
export const atOnce = { duration: 0 };
