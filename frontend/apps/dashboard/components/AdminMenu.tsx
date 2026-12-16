"use client";

import { Avatar, Icon, Menu, Skeleton } from "@dar-khadija/ui";
import { ExternalLink, LogOut, MonitorX } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { usePermissions } from "@/lib/auth/use-permissions";
import { useSignOut } from "@/lib/auth/use-sign-out";

const storefrontUrl = process.env.NEXT_PUBLIC_STOREFRONT_URL ?? "http://localhost:3000";

/** The signed-in admin's name, with what she can do about her own account. */
export function AdminMenu() {
  const t = useTranslations("dashboard");
  const locale = useLocale();
  const { admin } = usePermissions();
  const { signOut } = useSignOut();

  if (!admin) return <Skeleton className="h-8.5 w-8.5 rounded-pill! md:w-32" />;

  return (
    <Menu
      label={t("account.menu", { name: admin.fullName })}
      className="flex h-11 items-center gap-2 rounded-pill px-1 text-label text-ink hover:bg-surface-sunken"
      trigger={
        <>
          <Avatar name={admin.fullName} size="sm" tone="accent" />
          <span className="max-w-40 truncate max-md:hidden">{admin.fullName}</span>
          <Icon name="chevron-down" size={16} className="max-md:hidden" />
        </>
      }
      items={[
        { label: t("account.profile"), icon: "user", href: `/${locale}/profile` },
        { label: t("viewStore"), icon: ExternalLink, href: `${storefrontUrl}/${locale}` },
        { label: t("account.signOut"), icon: LogOut, onSelect: () => void signOut() },
        {
          label: t("account.signOutEverywhere"),
          icon: MonitorX,
          tone: "danger",
          onSelect: () => void signOut({ everywhere: true }),
        },
      ]}
    />
  );
}
