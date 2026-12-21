"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { type Locale, useLocale } from "../locale/LocaleProvider";
import { Icon, type IconProps } from "./Icon";

export interface AnnouncementBarProps {
  children: ReactNode;
  href?: string;
  link?: { label: string; href: string };
  icon?: IconProps["name"] | false;
  locale?: Locale;
}

export function AnnouncementBar({
  children,
  href,
  link,
  icon = "truck",
  locale,
}: AnnouncementBarProps) {
  const { t } = useLocale(locale);
  return (
    <section
      aria-label={t("announcement")}
      className="flex min-h-(--announcement-height) items-center justify-center gap-2 bg-surface-inverse px-4 py-1.5 text-center text-body-sm text-on-inverse"
    >
      {icon && <Icon name={icon} size={18} />}
      {href ? (
        <Link href={href} prefetch={false} className="font-semibold underline underline-offset-3">
          {children}
        </Link>
      ) : (
        <span>{children}</span>
      )}
      {link && (
        <Link href={link.href} className="font-semibold underline underline-offset-3">
          {link.label}
        </Link>
      )}
    </section>
  );
}
