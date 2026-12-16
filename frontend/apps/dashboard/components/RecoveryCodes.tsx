"use client";

import { Alert, Button, useLocale } from "@dar-khadija/ui";
import { useTranslations } from "next-intl";
import { CopyButton } from "./CopyButton";

/** The new codes. The API never shows them again. */
export function RecoveryCodes({ codes }: { codes: string[] }) {
  const t = useTranslations("dashboard.recoveryCodes");
  const { num } = useLocale();
  const text = codes.join("\n");

  function download() {
    const address = URL.createObjectURL(new Blob([text], { type: "text/plain" }));
    const link = document.createElement("a");
    link.href = address;
    link.download = "dar-khadija-recovery-codes.txt";
    link.click();
    URL.revokeObjectURL(address);
  }

  return (
    <div className="grid gap-4">
      <Alert tone="warning" title={t("onceTitle")}>
        {t("onceText")}
      </Alert>
      <ol className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,15rem),1fr))] gap-2.5">
        {codes.map((code, index) => (
          <li
            key={code}
            className="flex h-12 items-center justify-between gap-3 rounded-sm bg-surface-sunken px-4"
          >
            <span aria-hidden className="text-caption text-ink-muted">
              {num(index + 1)}
            </span>
            <span
              dir="ltr"
              className="[font-family:ui-monospace,Menlo,monospace] text-body font-semibold whitespace-nowrap text-ink"
            >
              {code}
            </span>
          </li>
        ))}
      </ol>
      <div className="flex flex-wrap gap-3">
        <CopyButton text={text} label={t("copy")} variant="outline" />
        <Button variant="outline" onClick={download}>
          {t("download")}
        </Button>
      </div>
    </div>
  );
}
