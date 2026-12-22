import type { Locale } from "@dar-khadija/i18n";
import { NextIntlClientProvider } from "next-intl";
import { getMessages } from "next-intl/server";
import type { ReactNode } from "react";

/**
 * The texts of the filter button, drawer and chips, which only the listings need (compare ProductMessages).
 */
export async function FilterMessages({
  locale,
  children,
}: {
  locale: Locale;
  children: ReactNode;
}) {
  const { storefront } = await getMessages({ locale });
  return (
    <NextIntlClientProvider
      locale={locale}
      timeZone="Africa/Cairo"
      messages={{ storefront: { listing: storefront.listing, filters: storefront.filters } }}
    >
      {children}
    </NextIntlClientProvider>
  );
}
