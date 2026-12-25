import type { Locale } from "@dar-khadija/i18n";
import { NextIntlClientProvider, useMessages } from "next-intl";
import type { ReactNode } from "react";

/** The texts of the review cards, which only the home section and /reviews need (compare FilterMessages). */
export function ReviewMessages({ locale, children }: { locale: Locale; children: ReactNode }) {
  const { storefront } = useMessages();
  return (
    <NextIntlClientProvider
      locale={locale}
      timeZone="Africa/Cairo"
      messages={{ storefront: { reviews: storefront.reviews } }}
    >
      {children}
    </NextIntlClientProvider>
  );
}
