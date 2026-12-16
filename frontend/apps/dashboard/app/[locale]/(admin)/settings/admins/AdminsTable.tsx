"use client";

import { Avatar, Badge, DataTable, Icon, IconButton, Menu, type MenuItem } from "@dar-khadija/ui";
import { EllipsisVertical, History, KeyRound, Pencil, ShieldOff } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { RoleBadge, TwoFactorBadge } from "@/components/RoleBadge";
import { usePermissions } from "@/lib/auth/use-permissions";
import { useWhen } from "@/lib/use-when";
import { type Admin, type Status, statusOf } from "./admin";

const statusLooks = {
  active: { tone: "success", text: "active" },
  waiting: { tone: "warning", text: "waitingBadge" },
  suspended: { tone: "danger", text: "suspended" },
} as const satisfies Record<Status, unknown>;

interface AdminsTableProps {
  /** Undefined while loading. */
  admins: Admin[] | undefined;
  onEdit: (admin: Admin) => void;
  onResetPassword: (admin: Admin) => void;
  onTurnOffTwoFactor: (admin: Admin) => void;
}

export function AdminsTable({ admins, onEdit, ...actions }: AdminsTableProps) {
  const t = useTranslations("dashboard.admins");
  const twoFactor = useTranslations("dashboard.twoFactor");
  const { admin: me } = usePermissions();
  const when = useWhen();

  return (
    <DataTable
      caption={t("title")}
      rows={admins ?? []}
      loading={!admins}
      rowKey={({ id }) => id}
      empty={t("empty")}
      columns={[
        {
          id: "admin",
          header: t("admin"),
          cell: (admin) => (
            <div className="flex items-center gap-3">
              <Avatar name={admin.fullName} />
              <div className="min-w-0">
                <p className="text-label whitespace-nowrap text-ink">
                  {admin.fullName}
                  {admin.id === me?.id && <span className="text-accent-text"> {t("you")}</span>}
                </p>
                <p className="text-body-sm text-ink-muted">
                  <bdi dir="ltr">{admin.email}</bdi>
                </p>
              </div>
            </div>
          ),
        },
        { id: "role", header: t("role"), cell: ({ role }) => <RoleBadge role={role} /> },
        {
          id: "twoFactor",
          header: twoFactor("name"),
          cell: ({ twoFactorEnabled }) => <TwoFactorBadge enabled={twoFactorEnabled} />,
        },
        {
          id: "status",
          header: t("status"),
          cell: (admin) => {
            const { tone, text } = statusLooks[statusOf(admin)];
            return <Badge tone={tone}>{t(text)}</Badge>;
          },
        },
        {
          id: "lastLogin",
          header: t("lastLogin"),
          cell: ({ lastLoginAt }) => (
            <span className="whitespace-nowrap text-ink-muted">
              {lastLoginAt ? when(lastLoginAt) : t("never")}
            </span>
          ),
        },
        {
          id: "actions",
          header: <span className="sr-only">{t("actions")}</span>,
          cell: (admin) => (
            <div className="flex justify-end gap-2">
              <IconButton
                icon={Pencil}
                variant="outline"
                label={t("edit", { name: admin.fullName })}
                onClick={() => onEdit(admin)}
                className="border-line!"
              />
              <MoreActions admin={admin} isMe={admin.id === me?.id} {...actions} />
            </div>
          ),
        },
      ]}
    />
  );
}

function MoreActions({
  admin,
  isMe,
  onResetPassword,
  onTurnOffTwoFactor,
}: { admin: Admin; isMe: boolean } & Pick<
  AdminsTableProps,
  "onResetPassword" | "onTurnOffTwoFactor"
>) {
  const t = useTranslations("dashboard.admins");
  const locale = useLocale();
  const items: MenuItem[] = [
    {
      label: t("history"),
      icon: History,
      href: `/${locale}/settings/audit-log?adminId=${admin.id}`,
    },
  ];
  // Her own password and two-step verification are changed from her profile (FR-006).
  if (!isMe) {
    items.unshift({
      label: t("resetPassword"),
      icon: KeyRound,
      onSelect: () => onResetPassword(admin),
    });
    if (admin.twoFactorEnabled) {
      items.push({
        label: t("turnOffTwoFactor"),
        icon: ShieldOff,
        tone: "danger",
        onSelect: () => onTurnOffTwoFactor(admin),
      });
    }
  }

  return (
    <Menu
      label={t("more", { name: admin.fullName })}
      trigger={<Icon name={EllipsisVertical} size={22} />}
      items={items}
      className="grid size-11 flex-none place-items-center rounded-pill border-[1.5px] border-line text-ink transition duration-fast hover:bg-surface-sunken"
    />
  );
}
