"use client";

import { ApiProvider } from "@dar-khadija/api-client";
import type { Locale } from "@dar-khadija/i18n";
import { AccountNav } from "@dar-khadija/ui";
import { useTranslations } from "next-intl";
import { usePathname } from "next/navigation";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { askToSignIn } from "@/lib/auth/leaveAccount";
import { sendWithRenewal } from "@/lib/auth/renewSession";
import { useIsCustomer } from "@/lib/shop/ShopProvider";
import { LogoutButton } from "./LogoutButton";

/** The pages of her account (010) with the way between them. A sign-in that has ended leads to the sign-in page. */
export function AccountFrame({ locale, children }: { locale: Locale; children: ReactNode }) {
  const t = useTranslations("storefront.account");
  const pathname = usePathname();
  const [send] = useState(() => sendWithRenewal(() => askToSignIn(locale)));
  const home = `/${locale}/account`;
  const links = [
    { label: t("profile.title"), href: home, icon: "user" as const },
    { label: t("orders.title"), href: `${home}/orders`, icon: "bag" as const },
    { label: t("favorites.title"), href: `${home}/favorites`, icon: "heart" as const },
    { label: t("addresses.title"), href: `${home}/addresses`, icon: "pin" as const },
  ];

  useSignedOutElsewhere(locale);

  return (
    // The session comes as cookies of the storefront's own address.
    <ApiProvider baseUrl="" fetch={send}>
      <AccountNav
        label={t("label")}
        links={links.map((link) => ({ ...link, active: link.href === pathname }))}
      >
        <LogoutButton locale={locale} />
      </AccountNav>
      {children}
    </ApiProvider>
  );
}

/** She logged out in another tab, or changed her phone in another browser: this page still shows her details. */
function useSignedOutElsewhere(locale: Locale) {
  const isCustomer = useIsCustomer();
  const wasCustomer = useRef(false);

  useEffect(() => {
    // Until the server has answered she only seems to be a guest.
    if (wasCustomer.current && !isCustomer) askToSignIn(locale);
    wasCustomer.current = isCustomer;
  }, [isCustomer, locale]);
}
