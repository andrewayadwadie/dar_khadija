import { isLocale } from "@dar-khadija/i18n";
import { NextIntlClientProvider } from "next-intl";
import { getMessages, setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import { AccountFrame } from "@/components/account/AccountFrame";

/** Her account (010). `proxy.ts` sends a guest to the sign-in; what is hers is read in the browser. */
export default async function AccountLayout({
  children,
  params,
}: LayoutProps<"/[locale]/account">) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  setRequestLocale(locale);
  const { storefront } = await getMessages({ locale });
  const { code, errors, profile } = storefront.login;
  const { status, edit, delete: remove, deletion } = storefront.rate;
  const { subtotal, shipping, shippingFree, coupon } = storefront.cart;

  return (
    // The footer starts below the screen, so it does not move when the placeholders make way.
    <div className="mx-auto grid min-h-dvh max-w-max grid-cols-1 content-start gap-6 px-4 pt-8 pb-16 md:px-6 lg:grid-cols-[14rem_minmax(0,1fr)] lg:gap-10 lg:pb-24">
      <NextIntlClientProvider
        locale={locale}
        messages={{
          storefront: {
            account: storefront.account,
            // The totals of an order read as those of the bag.
            cart: {
              subtotal,
              shipping,
              shippingFree,
              coupon: { discount: coupon.discount, shipping: coupon.shipping },
            },
            login: { code, errors, profile },
            // My reviews says and asks the same as the form on a product's page.
            rate: { status, edit, delete: remove, deletion },
          },
        }}
      >
        <AccountFrame locale={locale}>{children}</AccountFrame>
      </NextIntlClientProvider>
    </div>
  );
}
