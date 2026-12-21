import type { Locale } from "@dar-khadija/i18n";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { getProducts } from "@/lib/api";
import { lastPage, readPage, SERVER_PAGES } from "@/lib/listing";
import { ListingPage } from "./ListingPage";

const texts = { "best-sellers": "bestSellers", new: "newIn" } as const;
const paths = { "best-sellers": "/best-sellers", new: "/new" } as const;

/**
 * /best-sellers or /new: a list across every category, in the category page's frame with Load more.
 * The address's page says how many pages are shown, as on a category.
 */
export async function CollectionPage({
  locale,
  collection,
  page: query,
}: {
  locale: Locale;
  collection: "best-sellers" | "new";
  /** The `page` in the address, not yet checked. */
  page: string | string[] | undefined;
}) {
  const page = readPage(query);
  if (!page) notFound();
  const shown = Math.min(page, SERVER_PAGES);
  const [t, ...pages] = await Promise.all([
    getTranslations({ locale, namespace: "storefront" }),
    ...Array.from({ length: shown }, (_, index) =>
      getProducts(locale, { collection, page: index + 1 }),
    ),
  ]);
  const total = pages[0]?.total ?? 0;
  if (page > lastPage(total)) notFound();
  const title = t(`${texts[collection]}.title`);

  return (
    <ListingPage
      locale={locale}
      breadcrumbs={[{ label: t("nav.home"), href: `/${locale}` }, { label: title }]}
      title={title}
      count={total}
      description={t(`${texts[collection]}.lead`)}
      products={pages.flatMap((each) => each?.items ?? [])}
      more={{ query: { collection }, path: `/${locale}${paths[collection]}`, total, shown }}
    />
  );
}
