import { isLocale } from "@dar-khadija/i18n";
import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import { OrderPlaced } from "@/components/checkout/OrderPlaced";

type Props = PageProps<"/[locale]/checkout/success/[number]">;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const t = await getTranslations({ locale, namespace: "storefront.checkout.placed" });
  // Not that it worked: only the order itself, read in the browser, can say so.
  return { title: t("number"), robots: { index: false, follow: false } };
}

export default async function OrderPlacedPage({ params }: Props) {
  const { locale, number } = await params;
  if (!isLocale(locale)) notFound();
  setRequestLocale(locale);
  return <OrderPlaced locale={locale} number={number} />;
}
