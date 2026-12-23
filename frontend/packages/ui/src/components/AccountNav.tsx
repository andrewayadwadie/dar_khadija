"use client";

import Link from "next/link";
import { type ReactNode, useEffect, useRef } from "react";
import { cx } from "../cx";
import { Icon, type IconProps } from "./Icon";

export interface AccountNavProps {
  /** Names the navigation for screen readers. */
  label: string;
  links: { label: string; href: string; icon: IconProps["name"]; active?: boolean }[];
  /** Comes last and is no page, such as logging out. */
  children?: ReactNode;
}

/** Moves only the row. scrollIntoView would also move the page to it, for example after a reload further down. */
function centre(row: Element | null, link: Element | null | undefined) {
  if (!row || !link) return;
  const middle = (element: Element) => {
    const { left, width } = element.getBoundingClientRect();
    return left + width / 2;
  };
  row.scrollBy?.({ left: middle(link) - middle(row), behavior: "instant" });
}

/** The pages of her account: a row that scrolls sideways on phones, a column beside the page on desktop. */
export function AccountNav({ label, links, children }: AccountNavProps) {
  const row = useRef<HTMLUListElement>(null);
  const active = links.find((link) => link.active)?.href;

  // On a phone the current page may be at the far end of the row.
  useEffect(() => {
    centre(row.current, row.current?.querySelector("[aria-current]"));
  }, [active]);

  return (
    <nav aria-label={label} className="min-w-0">
      <ul
        ref={row}
        // A browser leaves a link that it can show only in part where it is.
        onFocus={({ target }) => {
          if (target.matches(":focus-visible")) centre(row.current, target);
        }}
        className="-mx-4 flex gap-2 overflow-x-auto px-4 py-1 md:-mx-6 md:px-6 lg:mx-0 lg:grid lg:gap-1 lg:overflow-visible lg:p-0"
      >
        {links.map(({ href, icon, ...link }) => (
          <li key={href} className="flex-none">
            <Link
              href={href}
              prefetch={false}
              aria-current={link.active ? "page" : undefined}
              className={cx(
                "flex h-11 items-center gap-2 rounded-pill border-[1.5px] px-4 text-body whitespace-nowrap transition-colors duration-fast lg:rounded-sm lg:border-transparent",
                link.active
                  ? "border-secondary bg-surface-brand font-semibold text-ink-heading"
                  : "border-line-strong text-ink hover:bg-surface-sunken",
              )}
            >
              <Icon name={icon} />
              {link.label}
            </Link>
          </li>
        ))}
        {children && (
          <li className="flex-none lg:mt-2 lg:border-t lg:border-line lg:pt-2">{children}</li>
        )}
      </ul>
    </nav>
  );
}
