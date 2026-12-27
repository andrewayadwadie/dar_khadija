"use client";

import { useApi } from "@dar-khadija/api-client";
import { Button, cx, useLocale } from "@dar-khadija/ui";
import { useTranslations } from "next-intl";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { createContext, type ReactNode, useState } from "react";
import { PageHeader } from "@/components/PageHeader";
import { PeriodPicker, usePeriod } from "@/components/PeriodPicker";
import { useToast } from "@/components/ToastProvider";
import { downloadCsv } from "@/lib/download-csv";
import { periodPath } from "@/lib/period";
import { errorCode, useErrorText } from "@/lib/use-error-text";

const tabs = [
  "Sales",
  "Categories",
  "Products",
  "Governorates",
  "Coupons",
  "Cancellations",
] as const;
export const groups = ["Day", "Week", "Month"] as const;
type Group = (typeof groups)[number];
export const Grouping = createContext<{ groupBy: Group; change: (group: Group) => void }>({
  groupBy: "Day",
  change: () => {},
});

export function Reports({ children }: { children: ReactNode }) {
  const t = useTranslations("dashboard");
  const { lang } = useLocale();
  const path = usePathname();
  const period = usePeriod();
  const [groupBy, change] = useState<Group>("Day");
  const report = tabs.find((tab) => path.endsWith("/" + tab.toLowerCase())) ?? "Sales";
  const create = useApi().useMutation("post", "/api/v1/admin/reports/export");
  const toast = useToast();
  const toText = useErrorText();

  function download() {
    create.mutate(
      {
        body: { report, ...period, groupBy: report === "Sales" ? groupBy : undefined },
        parseAs: "text",
      },
      {
        onSuccess: (csv) => downloadCsv(csv, report.toLowerCase()),
        onError: (error) =>
          toast(
            "danger",
            errorCode(error) === "EXPORT_TOO_LARGE" ? t("reports.tooLarge") : toText(error),
          ),
      },
    );
  }
  return (
    <>
      <PageHeader
        title={t("nav.reports")}
        action={
          <Button variant="outline" loading={create.isPending} onClick={download}>
            {t("orders.export")}
          </Button>
        }
      />
      <nav aria-label={t("nav.reports")} className="flex flex-wrap gap-2">
        {tabs.map((tab) => (
          <Link
            key={tab}
            href={periodPath(`/${lang}/reports/${tab.toLowerCase()}`, period)}
            prefetch={false}
            aria-current={report === tab ? "page" : undefined}
            className={cx(
              "inline-flex min-h-11 items-center rounded-pill border px-4.5 text-label transition-colors",
              report === tab
                ? "border-transparent bg-secondary font-semibold text-on-secondary"
                : "border-line bg-surface-raised text-ink hover:bg-surface-sunken",
            )}
          >
            {t(`reports.tabs.${tab}`)}
          </Link>
        ))}
      </nav>
      <PeriodPicker />
      <p className="text-body text-ink-muted">{t(`reports.notes.${report}`)}</p>
      <Grouping value={{ groupBy, change }}>{children}</Grouping>
    </>
  );
}
