import { isLocale } from "@dar-khadija/i18n";
import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import { OrderDetail } from "@/components/account/OrderDetail";
import { getPublicSettings } from "@/lib/api";

type Props = PageProps<"/[locale]/account/orders/[number]">;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const t = await getTranslations({ locale, namespace: "storefront.account.orders.order" });
  return { title: t("progress"), robots: { index: false, follow: false } };
}

export default async function OrderPage({ params }: Props) {
  const { locale, number } = await params;
  if (!isLocale(locale)) notFound();
  setRequestLocale(locale);
  const [t, { whatsApp }] = await Promise.all([
    getTranslations({ locale, namespace: "storefront.account.orders.order" }),
    getPublicSettings(locale),
  ]);

  return (
    <div className="grid w-full max-w-narrow content-start gap-6">
      {/* The number stays on one line, also on the narrowest phones. */}
      <h1 className="font-display text-heading-1 break-words text-ink-heading max-[359px]:text-heading-2">
        {t("title")}{" "}
        <bdi dir="ltr" className="whitespace-nowrap">
          {number}
        </bdi>
      </h1>
      <OrderDetail locale={locale} number={number} whatsApp={whatsApp} />
    </div>
  );
}
