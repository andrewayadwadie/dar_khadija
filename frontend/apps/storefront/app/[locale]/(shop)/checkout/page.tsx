import { isLocale } from "@dar-khadija/i18n";
import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import { CheckoutView } from "@/components/checkout/CheckoutView";
import { getPublicSettings } from "@/lib/api";

type Props = PageProps<"/[locale]/checkout">;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const t = await getTranslations({ locale, namespace: "storefront.checkout" });
  return { title: t("title"), robots: { index: false, follow: true } };
}

export default async function CheckoutPage({ params }: Props) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  setRequestLocale(locale);
  const [t, { whatsApp }] = await Promise.all([
    getTranslations({ locale, namespace: "storefront.checkout" }),
    getPublicSettings(locale),
  ]);

  return (
    <>
      <h1 className="font-display text-heading-1 text-ink-heading">{t("title")}</h1>
      <CheckoutView locale={locale} whatsApp={whatsApp} />
    </>
  );
}
