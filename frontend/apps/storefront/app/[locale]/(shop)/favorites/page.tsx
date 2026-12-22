import { isLocale } from "@dar-khadija/i18n";
import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import { FavoritesView } from "@/components/favorites/FavoritesView";

type Props = PageProps<"/[locale]/favorites">;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const t = await getTranslations({ locale, namespace: "storefront.favorites" });
  return { title: t("title"), robots: { index: false, follow: true } };
}

export default async function FavoritesPage({ params }: Props) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  setRequestLocale(locale);
  const t = await getTranslations({ locale, namespace: "storefront.favorites" });

  return (
    // The footer starts below the screen, so it does not move when the placeholders make way.
    <div className="mx-auto grid min-h-dvh max-w-max grid-cols-1 content-start gap-6 px-4 pt-8 pb-16 md:px-6 lg:pb-24">
      <h1 className="font-display text-display-lg text-ink-heading">{t("title")}</h1>
      <FavoritesView locale={locale} />
    </div>
  );
}
