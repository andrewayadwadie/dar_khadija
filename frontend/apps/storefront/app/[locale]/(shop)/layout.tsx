import { isLocale } from "@dar-khadija/i18n";
import { NextIntlClientProvider } from "next-intl";
import { getMessages, setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import { Providers } from "@/components/Providers";
import { Shell } from "@/components/Shell";

export default async function ShopLayout({ children, params }: LayoutProps<"/[locale]">) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  setRequestLocale(locale);
  const { storefront } = await getMessages({ locale });

  return (
    // Only what browser code draws: the cards Load more adds and its own texts.
    <NextIntlClientProvider
      locale={locale}
      timeZone="Africa/Cairo"
      messages={{
        storefront: {
          badges: storefront.badges,
          listing: storefront.listing,
          quickAdd: storefront.quickAdd,
        },
      }}
    >
      <Providers>
        <Shell locale={locale}>{children}</Shell>
      </Providers>
    </NextIntlClientProvider>
  );
}
