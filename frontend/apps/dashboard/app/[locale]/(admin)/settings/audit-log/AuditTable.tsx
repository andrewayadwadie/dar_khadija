"use client";

import type { components } from "@dar-khadija/api-client";
import { formatShortDate, formatTime } from "@dar-khadija/i18n";
import { Badge, type BadgeProps, DataTable, Icon, IconButton, useLocale } from "@dar-khadija/ui";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { type Entry, useEntryTexts } from "./use-entry-texts";

type Admin = components["schemas"]["AdminDetails"];

const tones: Record<string, BadgeProps["tone"]> = {
  Created: "success",
  Updated: "brand",
  Deleted: "danger",
  SignInFailed: "warning",
  LockedOut: "danger",
  SessionReused: "danger",
  PasswordReset: "warning",
  TwoFactorTurnedOn: "success",
  TwoFactorTurnedOff: "warning",
};

export function AuditTable({
  entries,
  admins,
}: {
  /** Undefined while loading. */
  entries: Entry[] | undefined;
  /** For the names of the admins that were changed. */
  admins: Admin[] | undefined;
}) {
  const t = useTranslations("dashboard.audit");
  const texts = useEntryTexts();
  const { lang } = useLocale();
  const [opened, setOpened] = useState<Entry["id"]>();

  function itemOf({ entityType, entityId }: Entry) {
    if (!entityId) return null;
    const admin =
      entityType === "AdminUser" ? admins?.find(({ id }) => String(id) === entityId) : undefined;
    return admin?.fullName ?? <bdi dir="ltr">#{entityId}</bdi>;
  }

  return (
    <DataTable
      caption={t("title")}
      rows={entries ?? []}
      loading={!entries}
      rowKey={({ id }) => id}
      empty={t("empty")}
      details={(entry) =>
        entry.id === opened && entry.changes && <Changes changes={entry.changes} />
      }
      columns={[
        {
          id: "time",
          header: t("time"),
          cell: ({ createdAt }) => (
            <time dateTime={createdAt} className="grid whitespace-nowrap">
              <span className="text-label text-ink">{formatTime(createdAt, lang)}</span>
              <span className="text-caption text-ink-muted">
                {formatShortDate(createdAt, lang)}
              </span>
            </time>
          ),
        },
        {
          id: "admin",
          header: t("admin"),
          cell: ({ adminName, category }) =>
            adminName ?? (
              <span className="text-ink-muted">
                {t(category === "SignIn" ? "unknown" : "server")}
              </span>
            ),
        },
        {
          id: "action",
          header: t("action"),
          cell: ({ action }) => (
            <Badge tone={tones[action] ?? "neutral"}>{texts.action(action)}</Badge>
          ),
        },
        {
          id: "item",
          header: t("item"),
          cell: (entry) => (
            <div className="grid">
              <span className="text-caption text-ink-muted">{texts.entity(entry.entityType)}</span>
              <span>{itemOf(entry)}</span>
            </div>
          ),
        },
        { id: "change", header: t("change"), cell: (entry) => <Summary entry={entry} /> },
        {
          id: "ip",
          header: t("ip"),
          cell: ({ ip }) =>
            ip && (
              <bdi dir="ltr" className="text-ink-muted">
                {ip}
              </bdi>
            ),
        },
        {
          id: "details",
          header: <span className="sr-only">{t("details")}</span>,
          cell: ({ id, changes }) =>
            changes && (
              <div className="flex justify-end">
                <IconButton
                  icon="chevron-down"
                  size="sm"
                  variant="quiet"
                  label={t(id === opened ? "hide" : "show")}
                  aria-expanded={id === opened}
                  onClick={() => setOpened(id === opened ? undefined : id)}
                  className="bg-surface-raised aria-expanded:[&_svg]:rotate-180"
                />
              </div>
            ),
        },
      ]}
    />
  );
}

/** One changed field shows its values, several show their names. */
function Summary({ entry: { action, changes } }: { entry: Entry }) {
  const texts = useEntryTexts();
  const t = useTranslations("dashboard");
  const { lang } = useLocale();
  const fields = Object.entries(changes ?? {});
  const [first] = fields;

  if (!first) return <span className="text-ink-muted">{t("common.none")}</span>;
  if (action === "Updated" && fields.length === 1) {
    const [field, { old, new: next }] = first;
    return (
      <span className="flex flex-wrap items-center gap-1.5">
        {/* "Active → Suspended" needs no name before it. */}
        {field !== "isActive" && `${texts.field(field)}: `}
        {texts.value(field, old)}
        <Icon name="arrow-end" size={16} label={t("audit.after")} className="text-ink-muted" />
        {texts.value(field, next)}
      </span>
    );
  }
  const role = changes?.role;
  if (action === "Created" && role) {
    return `${texts.field("role")}: ${texts.value("role", role.new)}`;
  }
  return fields.map(([field]) => texts.field(field)).join(lang === "ar" ? "، " : ", ");
}

function Changes({ changes }: { changes: NonNullable<Entry["changes"]> }) {
  const t = useTranslations("dashboard.audit");
  const texts = useEntryTexts();
  const cell = "py-2.5 pe-6 text-start align-top";

  return (
    <div className="rounded-sm border border-line bg-surface-raised px-5 py-2">
      <table className="w-full text-body-sm">
        <caption className="sr-only">{t("details")}</caption>
        <thead className="text-ink-muted">
          <tr>
            {(["field", "before", "after"] as const).map((name) => (
              <th key={name} scope="col" className={`${cell} font-medium`}>
                {t(name)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {Object.entries(changes).map(([field, { old, new: next }]) => (
            <tr key={field} className="border-t border-line">
              <th scope="row" className={`${cell} font-normal text-ink-muted`}>
                {texts.field(field)}
              </th>
              <td className={cell}>
                <del className="inline-block rounded-xs bg-danger-soft px-2.5 py-0.5 text-ink">
                  <bdi>{texts.value(field, old)}</bdi>
                </del>
              </td>
              <td className={cell}>
                <ins className="inline-block rounded-xs bg-success-soft px-2.5 py-0.5 font-medium text-ink no-underline">
                  <bdi>{texts.value(field, next)}</bdi>
                </ins>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
