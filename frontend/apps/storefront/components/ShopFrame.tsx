import type { Locale } from "@dar-khadija/i18n";
import { NextIntlClientProvider } from "next-intl";
import { getMessages } from "next-intl/server";
import type { ReactNode } from "react";
import { Providers } from "./Providers";
import { Shell } from "./Shell";

/**
 * The shop's header, footer and browser state around a page: the shop layout and both not-found
 * pages use it, since the header counts the bag and favourites and speaks through the browser's texts.
 */
export async function ShopFrame({ locale, children }: { locale: Locale; children: ReactNode }) {
  const { storefront } = await getMessages({ locale });

  return (
    // Only what browser code draws: the cards Load more adds, the header's counts and
    // their texts, the bag, and the search overlay.
    <NextIntlClientProvider
      locale={locale}
      timeZone="Africa/Cairo"
      messages={{
        storefront: {
          badges: storefront.badges,
          cart: storefront.cart,
          favorites: storefront.favorites,
          listing: storefront.listing,
          quickAdd: storefront.quickAdd,
          search: storefront.search,
        },
      }}
    >
      <Providers>
        <Shell locale={locale}>{children}</Shell>
      </Providers>
    </NextIntlClientProvider>
  );
}
