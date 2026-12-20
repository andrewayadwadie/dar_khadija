"use client";

import { Button, Icon } from "@dar-khadija/ui";
import { useTranslations } from "next-intl";
import { useWhen } from "@/lib/use-when";

export interface Difference {
  field: string;
  mine: string;
  latest: string;
  /** Numbers and addresses are read from left to right. */
  ltr?: boolean;
}

interface ConflictProps {
  savedAt: string | null;
  savedBy: string | null;
  differences: Difference[];
  onTakeLatest: () => void;
  onApplyMine: () => void;
}

/** Someone else saved the same data: shows what differs and lets her choose. Without a time, says none. */
export function Conflict({
  savedAt,
  savedBy,
  differences,
  onTakeLatest,
  onApplyMine,
}: ConflictProps) {
  const t = useTranslations("dashboard.store.conflict");
  const when = useWhen();
  const name = savedBy ?? t("someone");
  const time = savedAt ? when(savedAt) : "";

  return (
    <section
      role="alert"
      className="grid gap-4 rounded-lg border border-warning bg-warning-soft p-5 lg:p-6"
    >
      <div className="flex items-start gap-3 text-warning">
        <Icon name="alert" className="mt-0.5" />
        <div>
          <h2 className="text-title font-semibold">{t("title")}</h2>
          <p className="text-label font-normal">
            {savedAt ? t("lead", { name, when: time }) : t("leadNoTime", { name })}
          </p>
        </div>
      </div>
      {differences.length > 0 && (
        <div className="overflow-x-auto rounded-md border border-line bg-surface-raised">
          <table className="w-full min-w-120 text-start text-label font-normal text-ink">
            <thead className="bg-surface-sunken text-body-sm text-ink-muted">
              <tr>
                <th scope="col" className="px-4 py-2.5 text-start font-medium">
                  {t("field")}
                </th>
                <th scope="col" className="px-4 py-2.5 text-start font-medium">
                  {t("mine")}
                </th>
                <th scope="col" className="px-4 py-2.5 text-start font-medium">
                  {savedAt ? t("latest", { name, when: time }) : t("latestNoTime", { name })}
                </th>
              </tr>
            </thead>
            <tbody>
              {differences.map(({ field, mine, latest, ltr }) => (
                <tr key={field} className="border-t border-line align-top">
                  <th scope="row" className="px-4 py-3 text-start font-medium">
                    {field}
                  </th>
                  <td className="px-4 py-3">
                    <Value text={mine || t("empty")} ltr={ltr && !!mine} tone="mine" />
                  </td>
                  <td className="px-4 py-3">
                    <Value text={latest || t("empty")} ltr={ltr && !!latest} tone="latest" />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <div className="flex flex-wrap items-center gap-3">
        <Button onClick={onTakeLatest}>{t("takeLatest")}</Button>
        <Button variant="outline" onClick={onApplyMine}>
          {t("applyMine")}
        </Button>
      </div>
      <p className="text-body-sm text-ink-muted">{t("note")}</p>
    </section>
  );
}

function Value({ text, ltr, tone }: { text: string; ltr?: boolean; tone: "mine" | "latest" }) {
  return (
    <span
      dir={ltr ? "ltr" : undefined}
      className={`inline-block rounded-xs px-2 py-0.5 wrap-anywhere whitespace-pre-line ${
        tone === "mine" ? "bg-accent-soft text-accent-text" : "bg-success-soft text-success"
      }`}
    >
      {text}
    </span>
  );
}
