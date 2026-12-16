"use client";

import { formatCountdown, formatNumber } from "@dar-khadija/i18n";
import { AlertPanel } from "@dar-khadija/ui";
import { useLocale, useTranslations } from "next-intl";
import type { ReactNode } from "react";
import type { Lockout } from "@/lib/auth/use-lockout";

/**
 * The time left until a new try. Render it always: a screen reader hears the start and the end only
 * when the hidden status was there before, and never every second.
 */
export function LockoutNotice({
  lockout,
  children,
}: {
  lockout: Lockout | null;
  children?: ReactNode;
}) {
  const t = useTranslations("dashboard.auth.lockout");
  const locale = useLocale();
  const wait = lockout && t("wait", { time: formatCountdown(lockout.secondsLeft, locale) });

  return (
    <>
      <p role="status" className="sr-only">
        {lockout &&
          (lockout.secondsLeft > 0
            ? t("started", {
                count: lockout.minutesAtStart,
                shown: formatNumber(lockout.minutesAtStart, locale),
              })
            : t("over"))}
      </p>
      {lockout && (
        <AlertPanel
          tone="warning"
          className="tabular-nums"
          title={
            lockout.secondsLeft > 0 ? (
              wait
            ) : (
              // Keeps the room of the countdown, which may need one more line.
              <span className="grid">
                <span aria-hidden className="invisible col-start-1 row-start-1">
                  {wait}
                </span>
                <span className="col-start-1 row-start-1">{t("over")}</span>
              </span>
            )
          }
        >
          {children}
        </AlertPanel>
      )}
    </>
  );
}
