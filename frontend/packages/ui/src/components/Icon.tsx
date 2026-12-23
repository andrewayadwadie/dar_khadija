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
  "chevron-start": ["M15 6l-6 6 6 6"],
  "chevron-end": ["M9 6l6 6-6 6"],
  "arrow-end": ["M5 12h14", "M13 6l6 6-6 6"],
  logout: ["M10 5H6v14h4", "M10 12h9", "M15.5 8.5L19 12l-3.5 3.5"],
  truck: [
    "M3 6h11v10H3z",
    "M14 10h4l3 3v3h-7",
    "M7 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4z",
    "M17 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4z",
  ],
  pin: [
    "M12 21s-7-6-7-11a7 7 0 0 1 14 0c0 5-7 11-7 11z",
    "M12 12.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z",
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
  whatsapp: [
    "M4 20l1.2-4A8.2 8.2 0 1 1 8.2 19L4 20z",
    "M9.3 8.2c-.7.7-.6 1.8.6 3.4 1.3 1.8 2.9 2.9 4.2 2.9.7 0 1.4-.5 1.5-1.2l-1.9-1-.8.8c-.9-.4-1.7-1.2-2.1-2.1l.8-.8-.9-1.9c-.5 0-1 .2-1.4-.1z",
  ],
  facebook: [
    "M15.5 3.5h-2.2a4 4 0 0 0-4 4V10H6.5v3.5h2.8v7h3.5v-7h2.4l.8-3.5h-3.2V7.7c0-.4.3-.7.7-.7h2V3.5z",
  ],
  instagram: [
    "M8 3.5h8A4.5 4.5 0 0 1 20.5 8v8a4.5 4.5 0 0 1-4.5 4.5H8A4.5 4.5 0 0 1 3.5 16V8A4.5 4.5 0 0 1 8 3.5z",
    "M12 15.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7z",
    "M16.7 7.3h.01",
  ],
  tiktok: ["M13 4v11.2a3.4 3.4 0 1 1-3.4-3.4", "M13 4c.2 2.7 2 4.4 4.8 4.6"],
  x: ["M4.5 4.5h3.8l11.2 15h-3.8L4.5 4.5z", "M18.6 4.5l-5.9 6.6", "M11.1 13l-5.7 6.5"],
  youtube: [
    "M6 5.5h12a3 3 0 0 1 3 3v7a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3v-7a3 3 0 0 1 3-3z",
    "M10.3 9.2v5.6l4.7-2.8-4.7-2.8z",
  ],
  snapchat: [
    "M12 3.5c-2.7 0-4.4 1.9-4.4 4.5v2.2c-.6.3-1.3.1-1.9-.1-.5.6.3 1.3 1.8 1.8-.5 1.9-1.9 3.4-4 4 .2 1 1.5 1.3 2.7 1.4.2.5.2 1 .5 1.2.9.1 1.8-.3 2.7.2.8.5 1.5 1.3 2.6 1.3s1.8-.8 2.6-1.3c.9-.5 1.8-.1 2.7-.2.3-.2.3-.7.5-1.2 1.2-.1 2.5-.4 2.7-1.4-2.1-.6-3.5-2.1-4-4 1.5-.5 2.3-1.2 1.8-1.8-.6.2-1.3.4-1.9.1V8c0-2.6-1.7-4.5-4.4-4.5z",
  ],
  pinterest: [
    "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z",
    "M9.2 13.2a3.6 3.6 0 1 1 3.4 1.9c-.8 0-1.4-.3-1.8-.8",
    "M11.9 9.8L9.6 19.6",
  ],
  threads: [
    "M17 8.6c-.7-2.6-2.4-4.1-5-4.1-3.6 0-5.5 2.7-5.5 7.5s1.9 7.5 5.5 7.5c3 0 5-1.6 5-3.9 0-2.8-2.4-4-4.9-4-2 0-3.3.9-3.3 2.4 0 1.3 1 2.1 2.5 2.1 1.9 0 2.9-1.3 2.9-3.6 0-2.2-.9-3.2-2.6-3.2-1 0-1.8.4-2.2 1.1",
  ],
} as const;

export type IconName = keyof typeof paths;
export const iconNames = Object.keys(paths) as IconName[];

const mirrored: ReadonlySet<IconName> = new Set([
  "chevron-start",
  "chevron-end",
  "arrow-end",
  "logout",
]);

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
