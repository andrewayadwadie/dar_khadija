import type { LucideIcon } from "lucide-react";
import { cx } from "../cx";

/** Custom set: 24px grid, 1.75 stroke, round caps. */
const paths = {
  bag: ["M6 8h12l-1 12H7L6 8z", "M9 8V7a3 3 0 0 1 6 0v1"],
  heart: ["M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z"],
  search: ["M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14z", "M20 20l-4-4"],
  user: ["M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8z", "M4 20a8 8 0 0 1 16 0"],
  menu: ["M4 7h16", "M4 12h16", "M4 17h16"],
  close: ["M6 6l12 12", "M18 6L6 18"],
  plus: ["M12 5v14", "M5 12h14"],
  minus: ["M5 12h14"],
  check: ["M5 12.5l4.5 4.5L19 7.5"],
  "chevron-down": ["M6 9l6 6 6-6"],
  "chevron-end": ["M9 6l6 6-6 6"],
  "arrow-end": ["M5 12h14", "M13 6l6 6-6 6"],
  truck: [
    "M3 6h11v10H3z",
    "M14 10h4l3 3v3h-7",
    "M7 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4z",
    "M17 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4z",
  ],
  trash: ["M5 7h14", "M10 7V5h4v2", "M7 7l1 13h8l1-13"],
  info: ["M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z", "M12 11v5", "M12 8h.01"],
  alert: ["M12 4l9 16H3L12 4z", "M12 10v4", "M12 17h.01"],
  hanger: ["M12 7a2 2 0 1 1 2-2", "M12 7v2", "M12 9l9 7H3l9-7z"],
  filter: ["M4 6h16", "M7 12h10", "M10 18h4"],
  star: ["M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8L3.5 9.7l5.9-.9L12 3.5z"],
  sun: [
    "M12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8z",
    "M12 2.5v2",
    "M12 19.5v2",
    "M4.6 4.6l1.4 1.4",
    "M18 18l1.4 1.4",
    "M2.5 12h2",
    "M19.5 12h2",
    "M4.6 19.4L6 18",
    "M18 6l1.4-1.4",
  ],
  moon: ["M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"],
  globe: [
    "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z",
    "M3 12h18",
    "M12 3c2.5 2.6 3.8 5.6 3.8 9s-1.3 6.4-3.8 9c-2.5-2.6-3.8-5.6-3.8-9S9.5 5.6 12 3z",
  ],
} as const;

export type IconName = keyof typeof paths;
export const iconNames = Object.keys(paths) as IconName[];

const mirrored: ReadonlySet<IconName> = new Set(["chevron-end", "arrow-end"]);

export interface IconProps {
  /** One of the brand's own icons, or any Lucide icon when the brand has none. */
  name: IconName | LucideIcon;
  size?: number;
  filled?: boolean;
  /** Leave out when the text next to it already says the same. */
  label?: string;
  className?: string;
}

export function Icon({ name, size = 20, filled, label, className }: IconProps) {
  const shared = {
    fill: filled ? "currentColor" : "none",
    strokeWidth: 1.75,
    role: label ? "img" : undefined,
    "aria-label": label,
    "aria-hidden": label ? undefined : true,
  };

  if (typeof name !== "string") {
    const Lucide = name;
    return <Lucide {...shared} size={size} className={cx("flex-none", className)} />;
  }

  return (
    <svg
      {...shared}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={cx("flex-none", mirrored.has(name) && "rtl:-scale-x-100", className)}
    >
      {paths[name].map((d) => (
        <path key={d} d={d} />
      ))}
    </svg>
  );
}
