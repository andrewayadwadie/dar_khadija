"use client";

import { Icon } from "@dar-khadija/ui";
import { useLocale, useTranslations } from "next-intl";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { usePermissions } from "@/lib/auth/use-permissions";
import { type Section, sectionOf } from "@/lib/navigation";

export function SidebarLink({ section }: { section: Section }) {
  const t = useTranslations("dashboard.nav");
  const locale = useLocale();
  const current = sectionOf(usePathname()) === section;
  const { can } = usePermissions();

  return (
    <Link
      href={`/${locale}${section.path}`}
      prefetch={false}
      aria-current={current ? "page" : undefined}
      className="flex h-11 items-center gap-3 rounded-pill px-3 text-title text-ink hover:bg-surface-sunken aria-[current]:bg-accent-soft aria-[current]:text-accent-text"
    >
      <Icon name={section.icon} />
      <span className="min-w-0 flex-1 truncate">{t(section.key)}</span>
      {section.write && !can(section.write) && (
        <span className="rounded-pill bg-surface-sunken px-2 py-0.5 text-caption text-ink-muted">
          {t("viewOnly")}
        </span>
      )}
    </Link>
  );
}
