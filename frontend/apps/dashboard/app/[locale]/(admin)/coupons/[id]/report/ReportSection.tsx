"use client";

import { Button } from "@dar-khadija/ui";
import { useMutation } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { type ReactNode, useId } from "react";
import { useToast } from "@/components/ToastProvider";
import { downloadCsv } from "@/lib/download-csv";
import { errorCode, useErrorText } from "@/lib/use-error-text";

/** One of the report's tables, with the button that saves all its rows as a file. */
export function ReportSection({
  title,
  lead,
  file,
  onExport,
  children,
}: {
  title: string;
  lead?: string;
  /** The name of the file, without its ending. */
  file: string;
  onExport: () => Promise<string>;
  children: ReactNode;
}) {
  const t = useTranslations("dashboard.coupons.report");
  const id = useId();
  const toast = useToast();
  const errorText = useErrorText();
  const save = useMutation({
    mutationFn: onExport,
    onSuccess: (csv) => downloadCsv(csv, file),
    onError: (error) =>
      toast("danger", errorCode(error) === "EXPORT_TOO_LARGE" ? t("tooLarge") : errorText(error)),
  });

  return (
    <section aria-labelledby={id} className="grid grid-cols-1 gap-3">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="grid gap-0.5">
          <h2 id={id} className="font-display text-heading-3 text-ink-heading">
            {title}
          </h2>
          {lead && <p className="text-body-sm text-ink-muted">{lead}</p>}
        </div>
        <Button variant="outline" size="sm" loading={save.isPending} onClick={() => save.mutate()}>
          {t("export")}
          <span className="sr-only">: {title}</span>
        </Button>
      </div>
      {children}
    </section>
  );
}
