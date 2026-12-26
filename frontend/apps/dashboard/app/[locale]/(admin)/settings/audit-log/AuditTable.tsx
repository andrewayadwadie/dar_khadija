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
  ReportExported: "brand",
  OrdersExported: "brand",
  CustomersExported: "brand",
  CustomerBlocked: "danger",
  CustomerUnblocked: "success",
  CouponUsesExported: "brand",
  CouponCodesExported: "brand",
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
  /** For the names of the admins that were changed, or that have a message. */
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
        entry.id === opened &&
        entry.changes && (
          <Changes changes={entry.changes} entity={entry.entityType} admins={admins} />
        )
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

/** Fields named in the summary before it says "and N more". */
const namedFields = 3;
/** Values in the summary are cut shorter than in the details. */
const summaryValue = 60;

function cut(text: string) {
  return text.length > summaryValue ? `${text.slice(0, summaryValue).trimEnd()}…` : text;
}

/** One changed field shows its values, several show their names. */
function Summary({ entry: { action, changes, entityType } }: { entry: Entry }) {
  const texts = useEntryTexts();
  const t = useTranslations("dashboard");
  const { lang, num } = useLocale();
  const fields = Object.entries(changes ?? {});
  const [first] = fields;

  if (!first) return <span className="text-ink-muted">{t("common.none")}</span>;
  if (
    action === "Updated" &&
    fields.length === 1 &&
    (first[1].old != null || first[1].new != null)
  ) {
    const [field, { old, new: next }] = first;
    const dir = texts.isLatin(field) ? "ltr" : undefined;
    return (
      <span className="flex max-w-80 min-w-56 flex-wrap items-center gap-1.5 wrap-break-word">
        {/* "Active → Suspended" needs no name before it. */}
        {field !== "isActive" && field !== "isVisible" && `${texts.field(field, entityType)}: `}
        <bdi dir={dir}>{cut(texts.value(field, old, entityType))}</bdi>
        <Icon name="arrow-end" size={16} label={t("audit.after")} className="text-ink-muted" />
        <bdi dir={dir}>{cut(texts.value(field, next, entityType))}</bdi>
      </span>
    );
  }
  const role = changes?.role;
  if (action === "Created" && role) {
    return `${texts.field("role")}: ${texts.value("role", role.new)}`;
  }
  const names = fields.slice(0, namedFields).map(([field]) => texts.field(field, entityType));
  const rest = fields.length - names.length;
  if (rest > 0) names.push(t("audit.more", { shown: num(rest) }));
  return <span className="block max-w-80 min-w-56">{names.join(lang === "ar" ? "، " : ", ")}</span>;
}

function Changes({
  changes,
  entity,
  admins,
}: {
  changes: NonNullable<Entry["changes"]>;
  entity: string;
  admins: Admin[] | undefined;
}) {
  const t = useTranslations("dashboard.audit");
  const texts = useEntryTexts(admins);
  const cell = "py-2.5 pe-6 text-start align-top";

  return (
    <div className="rounded-sm border border-line bg-surface-raised px-5 py-2">
      <table className="w-full table-fixed text-body-sm">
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
                {texts.field(field, entity)}
              </th>
              {old == null && next == null ? (
                <td className={cell} colSpan={2}>
                  {t("valueHidden")}
                </td>
              ) : (
                <>
                  <td className={cell}>
                    <del className="inline-block max-w-full rounded-xs bg-danger-soft px-2.5 py-0.5 text-ink wrap-anywhere">
                      <bdi dir={texts.isLatin(field) ? "ltr" : undefined}>
                        {texts.value(field, old, entity)}
                      </bdi>
                    </del>
                  </td>
                  <td className={cell}>
                    <ins className="inline-block max-w-full rounded-xs bg-success-soft px-2.5 py-0.5 font-medium text-ink no-underline wrap-anywhere">
                      <bdi dir={texts.isLatin(field) ? "ltr" : undefined}>
                        {texts.value(field, next, entity)}
                      </bdi>
                    </ins>
                  </td>
                </>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
