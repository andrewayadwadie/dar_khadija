"use client";

import { cx } from "../cx";
import { type Locale } from "../locale/LocaleProvider";
import { SocialIcon, type SocialPlatform, useSocialName } from "./SocialIcon";

export interface SocialLinksProps {
  /** In the order of the settings. A store may have two pages on one platform. */
  links: { platform: SocialPlatform; url: string }[];
  /** What they stand on: `inverse` is the footer. */
  surface?: "light" | "inverse";
  locale?: Locale;
}

const surfaces = {
  light: "border-line-strong text-ink hover:bg-surface-sunken",
  inverse: "border-on-inverse/30 hover:bg-on-inverse/12",
};

/** The store's pages on other platforms, as round links named after them. Nothing without links. */
export function SocialLinks({ links, surface = "light", locale }: SocialLinksProps) {
  const nameOf = useSocialName(locale);
  if (links.length === 0) return null;

  return (
    <ul className="flex flex-wrap gap-2.5">
      {links.map(({ platform, url }) => (
        <li key={url}>
          <a
            href={url}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={nameOf(platform)}
            title={nameOf(platform)}
            className={cx(
              "grid size-11 place-items-center rounded-pill border transition duration-fast",
              surfaces[surface],
            )}
          >
            <SocialIcon platform={platform} size={22} />
          </a>
        </li>
      ))}
    </ul>
  );
}
