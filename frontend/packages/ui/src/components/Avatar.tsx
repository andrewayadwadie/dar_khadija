import { cx } from "../cx";

export interface AvatarProps {
  name: string;
  size?: "sm" | "md" | "lg";
  tone?: "brand" | "accent";
  className?: string;
}

const sizes = {
  sm: "size-8.5 text-label",
  md: "size-10 text-title",
  lg: "size-14 text-title-lg",
};
const tones = {
  brand: "bg-surface-brand text-ink-heading",
  accent: "bg-accent-soft text-ink-heading",
};

/** The first letters of two names, without "ال". The space keeps Arabic letters from joining. */
const initials = (name: string) =>
  name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => [...word.replace(/^ال(?=..)/, "")][0])
    .join(" ");

/**
 * Decoration: the full name belongs next to it. The letters come from CSS, so that they are not part
 * of the text of a button around them, which must match its accessible name.
 */
export function Avatar({ name, size = "md", tone = "brand", className }: AvatarProps) {
  return (
    <span
      aria-hidden
      data-initials={initials(name)}
      className={cx(
        "inline-grid flex-none place-items-center rounded-full font-semibold whitespace-nowrap before:content-[attr(data-initials)]",
        sizes[size],
        tones[tone],
        className,
      )}
    />
  );
}
