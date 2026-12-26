"use client";

import { formatShortDate, formatTime, Phone } from "@dar-khadija/i18n";
import { Badge, type BadgeProps, useLocale } from "@dar-khadija/ui";
import { useTranslations } from "next-intl";
import Link from "next/link";
import type { Column } from "@/components/DataTable";
import type { MessageStatus } from "./filters";
import type { MessageRow } from "./messages";

const statusTones: Record<MessageStatus, BadgeProps["tone"]> = {
  New: "warning",
  InProgress: "brand",
  Replied: "success",
  Closed: "neutral",
  Spam: "neutral",
};

/** The email shows only when it was given up: then this list is the only place that has the message. */
export function MessageBadges({
  status,
  isChecked,
  email,
}: Pick<MessageRow, "status" | "isChecked" | "email">) {
  const t = useTranslations("dashboard.messages");
  return (
    <span className="flex flex-wrap gap-1.5">
      <Badge tone={statusTones[status]}>{t(`statuses.${status}`)}</Badge>
      {!isChecked && <Badge tone="warning">{t("notChecked")}</Badge>}
      {email === "Failed" && <Badge tone="danger">{t("notEmailed")}</Badge>}
    </span>
  );
}

export function useColumns(): Column<MessageRow>[] {
  const t = useTranslations("dashboard");
  const { lang } = useLocale();

  return [
    {
      id: "name",
      header: t("messages.columns.name"),
      cell: ({ id, name, phone, type, isRead }) => (
        <div className="flex min-w-40 items-baseline gap-2">
          {!isRead && (
            <span className="size-2 flex-none rounded-full bg-accent-text">
              <span className="sr-only">{t("messages.unread")}</span>
            </span>
          )}
          <div className="grid justify-items-start gap-0.5">
            <Link
              href={`/${lang}/messages/${id}`}
              aria-label={t("messages.rowName", { name, topic: t(`messages.topics.${type}`) })}
              className={`rounded-xs wrap-anywhere text-ink-heading hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus ${isRead ? "" : "font-semibold"}`}
            >
              <bdi>{name}</bdi>
            </Link>
            {/* Not in the link: its spoken name leaves the phone out, and so it can be copied. */}
            <span className="text-caption whitespace-nowrap text-ink-muted">
              <Phone>{phone}</Phone>
            </span>
          </div>
        </div>
      ),
    },
    {
      id: "message",
      header: t("messages.columns.message"),
      cell: ({ excerpt, isRead }) => (
        <span
          dir="auto"
          className={`line-clamp-2 max-w-prose min-w-56 wrap-anywhere ${isRead ? "" : "font-semibold"}`}
        >
          {excerpt}
        </span>
      ),
    },
    {
      id: "topic",
      header: t("messages.columns.topic"),
      cell: ({ type }) => t(`messages.topics.${type}`),
      className: "whitespace-nowrap",
    },
    {
      id: "status",
      header: t("messages.columns.status"),
      cell: (message) => <MessageBadges {...message} />,
    },
    {
      id: "handledBy",
      header: t("messages.columns.handledBy"),
      cell: ({ handledBy }) => (handledBy ? <bdi>{handledBy}</bdi> : t("common.none")),
    },
    {
      id: "date",
      header: t("messages.columns.date"),
      cell: ({ sentAt }) => (
        <time dateTime={sentAt}>
          {formatShortDate(sentAt, lang)} {formatTime(sentAt, lang)}
        </time>
      ),
      className: "whitespace-nowrap",
    },
  ];
}
