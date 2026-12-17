"use client";

import { Button, cx } from "@dar-khadija/ui";
import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { useWhen } from "@/lib/use-when";

const dots = {
  saved: "bg-success",
  unsaved: "bg-warning",
  errors: "bg-danger",
  conflict: "bg-danger",
};

interface StickyBarProps {
  dot: keyof typeof dots;
  text: string;
  detail?: string;
  /** The buttons. */
  children: ReactNode;
}

/** Stays in view at the bottom of a form: how things stand, and the buttons. */
export function StickyBar({ dot, text, detail, children }: StickyBarProps) {
  return (
    <div className="sticky bottom-4 z-sticky flex flex-wrap items-center justify-between gap-x-6 gap-y-3 rounded-lg border border-line bg-surface-raised px-5 py-4 shadow-md lg:px-6">
      <div className="flex min-w-0 flex-wrap items-center gap-x-2 text-label">
        <span aria-hidden className={cx("size-2 flex-none rounded-full", dots[dot])} />
        <span role="status" className="text-ink">
          {text}
        </span>
        {detail && <span className="text-body-sm text-ink-muted">{`· ${detail}`}</span>}
      </div>
      <div className="flex flex-wrap gap-2 max-sm:w-full">{children}</div>
    </div>
  );
}

export interface SaveBarProps {
  state: keyof typeof dots;
  saving: boolean;
  savedAt: string | null;
  savedBy: string | null;
  onDiscard: () => void;
}

/** Holds the only primary button of a settings form. */
export function SaveBar({ state, saving, savedAt, savedBy, onDiscard }: SaveBarProps) {
  const t = useTranslations("dashboard.store.bar");
  const when = useWhen();
  const showsWhen = savedAt && (state === "saved" || state === "unsaved");

  return (
    <StickyBar
      dot={state}
      text={t(state)}
      detail={
        !showsWhen
          ? undefined
          : savedBy
            ? t("lastSavedBy", { when: when(savedAt), name: savedBy })
            : t("lastSaved", { when: when(savedAt) })
      }
    >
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
    </StickyBar>
  );
}
