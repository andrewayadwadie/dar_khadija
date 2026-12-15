"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

export interface SidebarLinkProps {
  href: string;
  /** Also marked as current on the pages below it, such as one order. */
  includeSubpages?: boolean;
  children: ReactNode;
}

export function SidebarLink({ href, includeSubpages = true, children }: SidebarLinkProps) {
  const pathname = usePathname();
  const current = pathname === href || (includeSubpages && pathname.startsWith(`${href}/`));

  return (
    <Link
      href={href}
      prefetch={false}
      aria-current={current ? "page" : undefined}
      className="flex items-center gap-2.5 rounded-sm px-3 py-2.25 text-label font-normal text-ink hover:bg-surface-sunken aria-[current]:bg-surface-brand aria-[current]:font-semibold aria-[current]:text-ink-heading"
    >
      {children}
    </Link>
  );
}
