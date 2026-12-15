/**
 * Joins class names. Two Tailwind classes for the same property do not override each other
 * by position, so a className that replaces a component's own style needs "!" (max-w-80!).
 */
export function cx(...names: (string | false | null | undefined)[]) {
  return names.filter(Boolean).join(" ");
}
