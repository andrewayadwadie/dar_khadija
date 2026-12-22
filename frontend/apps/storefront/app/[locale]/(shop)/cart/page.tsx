import { isLocale } from "@dar-khadija/i18n";
import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import { CartView } from "@/components/cart/CartView";

type Props = PageProps<"/[locale]/cart">;

/** Every bag is one shopper's own, so search engines do not list the page. */
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const t = await getTranslations({ locale, namespace: "storefront.cart" });
  return { title: t("title"), robots: { index: false, follow: true } };
}

/** The bag's own page (009, FR-007). The frame is prebuilt; what is in the bag is read in the browser. */
export default async function CartPage({ params }: Props) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  setRequestLocale(locale);
  const t = await getTranslations({ locale, namespace: "storefront.cart" });
  return (
    // The footer starts below the screen, so it does not move when the placeholders make way.
    <div className="mx-auto grid min-h-dvh max-w-max grid-cols-1 content-start gap-6 px-4 pt-8 pb-16 md:px-6 lg:pb-24">
      <h1 className="font-display text-display-lg text-ink-heading">{t("title")}</h1>
      <CartView locale={locale} layout="page" />
    </div>
  );
}
