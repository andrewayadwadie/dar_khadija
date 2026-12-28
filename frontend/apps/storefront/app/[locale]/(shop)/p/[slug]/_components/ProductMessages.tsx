import type { Locale } from "@dar-khadija/i18n";
import { NextIntlClientProvider } from "next-intl";
import { getMessages } from "next-intl/server";
import type { ReactNode } from "react";

/**
 * The texts the product page's browser parts draw (pickers, Add to bag, Notify me, stock line, rating), on top of the ones
 * every shop page sends (components/ShopFrame.tsx). Only this page pays for them.
 */
export async function ProductMessages({
  locale,
  children,
}: {
  locale: Locale;
  children: ReactNode;
}) {
  const { storefront } = await getMessages({ locale });
  const { phone, code, errors } = storefront.login;
  return (
    <NextIntlClientProvider
      locale={locale}
      timeZone="Africa/Cairo"
      messages={{
        storefront: {
          badges: storefront.badges,
          listing: storefront.listing,
          quickAdd: storefront.quickAdd,
          product: storefront.product,
          rate: storefront.rate,
          login: { phone, code, errors },
        },
      }}
    >
      {children}
    </NextIntlClientProvider>
  );
}
