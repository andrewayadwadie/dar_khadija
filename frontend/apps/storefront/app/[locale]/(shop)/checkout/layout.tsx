import { isLocale } from "@dar-khadija/i18n";
import { NextIntlClientProvider } from "next-intl";
import { getMessages, setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import { CustomerApi } from "@/components/account/CustomerApi";

/** The checkout and its confirmation (011). `proxy.ts` sends a guest to the sign-in; what is hers is read in the browser. */
export default async function CheckoutLayout({
  children,
  params,
}: LayoutProps<"/[locale]/checkout">) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  setRequestLocale(locale);
  const { storefront } = await getMessages({ locale });
  const { addresses, cancel } = storefront.account;

  return (
    // The footer starts below the screen, so it does not move when the placeholders make way.
    <div className="mx-auto grid min-h-dvh max-w-narrow grid-cols-1 content-start gap-6 px-4 pt-8 pb-16 md:px-6 lg:pb-24">
      <NextIntlClientProvider
        locale={locale}
        messages={{
          storefront: {
            checkout: storefront.checkout,
            cart: storefront.cart,
            account: { addresses, cancel },
            login: { errors: storefront.login.errors },
          },
        }}
      >
        <CustomerApi locale={locale}>{children}</CustomerApi>
      </NextIntlClientProvider>
    </div>
  );
}
