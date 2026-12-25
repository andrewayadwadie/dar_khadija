"use client";

import { Badge, Icon, useLocale } from "@dar-khadija/ui";
import { useTranslations } from "next-intl";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { usePermissions } from "@/lib/auth/use-permissions";
import { type Section, sectionOf } from "@/lib/navigation";
import { useReviewCounts } from "@/app/[locale]/(admin)/reviews/reviews";

export function SidebarLink({ section }: { section: Section }) {
  const t = useTranslations("dashboard.nav");
  const { lang } = useLocale();
  const current = sectionOf(usePathname()) === section;
  const { can } = usePermissions();

  return (
    <Link
      href={`/${lang}${section.path}`}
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
      {section.key === "reviews" && <PendingReviews />}
    </Link>
  );
}

/** How many comments wait for a decision; nothing when none does. */
function PendingReviews() {
  const t = useTranslations("dashboard.nav");
  const { num } = useLocale();
  const pending = useReviewCounts().data?.pending ?? 0;
  if (pending === 0) return null;

  return (
    <>
      {/* Keeps the number apart from the name of the section when they are read out. */}{" "}
      <Badge tone="warning">
        <span aria-hidden className="tabular-nums">
          {num(pending)}
        </span>
        <span className="sr-only">{t("pendingReviews", { shown: num(pending) })}</span>
      </Badge>
    </>
  );
}
