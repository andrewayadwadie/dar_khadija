"use client";

import { Button, cx } from "@dar-khadija/ui";
import { useTranslations } from "next-intl";
import { useWhen } from "@/lib/use-when";

export interface SaveBarProps {
  state: "saved" | "unsaved" | "errors" | "conflict";
  saving: boolean;
  savedAt: string | null;
  savedBy: string | null;
  onDiscard: () => void;
}

const dots = {
  saved: "bg-success",
  unsaved: "bg-warning",
  errors: "bg-danger",
  conflict: "bg-danger",
};

/** Stays in view at the bottom of a settings form, and holds its only primary button. */
export function SaveBar({ state, saving, savedAt, savedBy, onDiscard }: SaveBarProps) {
  const t = useTranslations("dashboard.store.bar");
  const when = useWhen();

  return (
    <div className="sticky bottom-4 z-sticky flex flex-wrap items-center justify-between gap-x-6 gap-y-3 rounded-lg border border-line bg-surface-raised px-5 py-4 shadow-md lg:px-6">
      <div className="flex min-w-0 flex-wrap items-center gap-x-2 text-label">
        <span aria-hidden className={cx("size-2 flex-none rounded-full", dots[state])} />
        <span role="status" className="text-ink">
          {t(state)}
        </span>
        {savedAt && (state === "saved" || state === "unsaved") && (
          <span className="text-body-sm text-ink-muted">
            {"· "}
            {savedBy
              ? t("lastSavedBy", { when: when(savedAt), name: savedBy })
              : t("lastSaved", { when: when(savedAt) })}
          </span>
        )}
      </div>
      <div className="flex flex-wrap gap-2 max-sm:w-full">
        <Button variant="ghost" disabled={state === "saved" || saving} onClick={onDiscard}>
          {t("discard")}
        </Button>
        {/* With a conflict the primary button is the one that settles it. */}
        <Button
          type="submit"
          variant={state === "conflict" ? "outline" : "primary"}
          disabled={state === "saved" || state === "conflict"}
          loading={saving}
          className="max-sm:flex-1"
        >
          {t("save")}
        </Button>
      </div>
    </div>
  );
}
