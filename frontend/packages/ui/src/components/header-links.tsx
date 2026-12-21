"use client";

import Link, { useLinkStatus } from "next/link";
import { cx } from "../cx";

export interface NavLink {
  label: string;
  href: string;
  active?: boolean;
  sale?: boolean;
  category?: boolean;
  /** Leads to a product listing: the page shows the listing skeleton while it opens. */
  listing?: boolean;
  children?: NavLink[];
}

export function HomePending() {
  const { pending } = useLinkStatus();
  return pending ? <span hidden data-home-pending /> : null;
}

/** Like HomePending, for a link to a category or another product listing. */
export function ListingPending() {
  const { pending } = useLinkStatus();
  return pending ? <span hidden data-listing-pending /> : null;
}

export const desktopLink =
  "relative py-2 font-medium wrap-anywhere hover:text-accent-text after:absolute after:inset-x-0 after:bottom-0 after:h-[3px] after:origin-[0%_50%] after:scale-x-0 after:rounded-pill after:bg-primary motion-safe:after:transition-transform motion-safe:after:duration-base rtl:after:origin-[100%_50%] hover:after:scale-x-100 focus-visible:after:scale-x-100 aria-[current]:text-accent-text aria-[current]:after:scale-x-100";

export function MenuLink({
  link,
  homeHref,
  className,
  onClick,
}: {
  link: NavLink;
  homeHref: string;
  className?: string;
  onClick?: () => void;
}) {
  return (
    <Link
      href={link.href}
      prefetch={false}
      onClick={onClick}
      aria-current={link.active ? "page" : undefined}
      className={cx(className, link.sale && "text-accent-text")}
    >
      {link.href === homeHref && <HomePending />}
      {link.listing && <ListingPending />}
      {link.label}
    </Link>
  );
}
