import { isLocale } from "@dar-khadija/i18n";
import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import { CollectionPage } from "@/components/listing/CollectionPage";
import { readPage } from "@/lib/listing";
import { countFilters, loadListingChoices } from "@/lib/listing-params";
import { createListingMetadata } from "@/lib/metadata";

type Props = PageProps<"/[locale]/new">;

/** REFRESH_SECONDS in lib/api.ts. Next.js reads only a number written here. */
export const revalidate = 25;

export async function generateMetadata({ params, searchParams }: Props): Promise<Metadata> {
  const [{ locale }, search] = await Promise.all([params, searchParams]);
  const page = readPage(search.page);
  if (!isLocale(locale) || !page) return {};
  const t = await getTranslations({ locale, namespace: "storefront.newIn" });
  return createListingMetadata(locale, {
    title: t("title"),
    description: t("description"),
    path: "/new",
    page,
    filtered: countFilters(loadListingChoices(search)) > 0,
  });
}

/** Every visible published product, newest first, like the home page's new arrivals (006 FR-008). */
export default async function NewInPage({ params, searchParams }: Props) {
  const [{ locale }, search] = await Promise.all([params, searchParams]);
  if (!isLocale(locale)) notFound();
  setRequestLocale(locale);
  return (
    <CollectionPage
      locale={locale}
      collection="new"
      page={search.page}
      choices={loadListingChoices(search)}
    />
  );
}
