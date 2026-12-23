import { isLocale } from "@dar-khadija/i18n";
import type { Metadata } from "next";
import { NextIntlClientProvider } from "next-intl";
import { getMessages, getTranslations, setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import { FavoritesView } from "@/components/favorites/FavoritesView";
import { besideNavGridClass } from "@/components/listing/grid";

type Props = PageProps<"/[locale]/account/favorites">;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const t = await getTranslations({ locale, namespace: "storefront.account.favorites" });
  return { title: t("title"), robots: { index: false, follow: true } };
}

/** The same list as behind the heart in the header (009), among the pages of her account. */
export default async function AccountFavoritesPage({ params }: Props) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  setRequestLocale(locale);
  const t = await getTranslations({ locale, namespace: "storefront.account.favorites" });
  const { badges, favorites, listing, quickAdd } = (await getMessages({ locale })).storefront;

  return (
    <div className="grid grid-cols-1 content-start gap-6">
      <h1 className="font-display text-heading-1 text-ink-heading">{t("title")}</h1>
      {/* The account hands its pages only its own texts. */}
      <NextIntlClientProvider
        locale={locale}
        messages={{ storefront: { badges, favorites, listing, quickAdd } }}
      >
        <FavoritesView locale={locale} grid={besideNavGridClass} />
      </NextIntlClientProvider>
    </div>
  );
}
