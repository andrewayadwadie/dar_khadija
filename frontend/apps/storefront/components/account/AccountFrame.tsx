"use client";

import type { Locale } from "@dar-khadija/i18n";
import { AccountNav } from "@dar-khadija/ui";
import { useTranslations } from "next-intl";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { CustomerApi } from "./CustomerApi";
import { LogoutButton } from "./LogoutButton";

/** The pages of her account (010) with the way between them. */
export function AccountFrame({ locale, children }: { locale: Locale; children: ReactNode }) {
  const t = useTranslations("storefront.account");
  const pathname = usePathname();
  const home = `/${locale}/account`;
  const links = [
    { label: t("profile.title"), href: home, icon: "user" as const },
    { label: t("orders.title"), href: `${home}/orders`, icon: "bag" as const },
    { label: t("reviews.title"), href: `${home}/reviews`, icon: "star" as const },
    { label: t("favorites.title"), href: `${home}/favorites`, icon: "heart" as const },
    { label: t("addresses.title"), href: `${home}/addresses`, icon: "pin" as const },
  ];

  return (
    <CustomerApi locale={locale}>
      <AccountNav
        label={t("label")}
        links={links.map((link) => ({
          ...link,
          // One of her orders has an address below the list, and no link of its own.
          active:
            link.href === pathname || (link.href !== home && pathname.startsWith(`${link.href}/`)),
        }))}
      >
        <LogoutButton locale={locale} />
      </AccountNav>
      {children}
    </CustomerApi>
  );
}
