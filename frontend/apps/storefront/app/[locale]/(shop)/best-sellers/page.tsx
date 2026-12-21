import { formatNumber, isLocale } from "@dar-khadija/i18n";
import { Breadcrumbs, Button } from "@dar-khadija/ui";
import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import { PageLinks } from "@/components/PageLinks";
import { StoreProductCard } from "@/components/StoreProductCard";
import { getBestSellers } from "@/lib/api";

type Props = PageProps<"/[locale]/best-sellers">;

/** REFRESH_SECONDS in lib/api.ts. Next.js reads only a number written here. */
export const revalidate = 25;

/** Page 1 has no query. Anything else that is not a page number is not found. */
function readPage(value: string | string[] | undefined) {
  if (value === undefined) return 1;
  return typeof value === "string" && /^[1-9][0-9]{0,5}$/.test(value) ? Number(value) : null;
}

export async function generateMetadata({ params, searchParams }: Props): Promise<Metadata> {
  const [{ locale }, { page: query }] = await Promise.all([params, searchParams]);
  const page = readPage(query);
  if (!isLocale(locale) || !page) return {};
  const t = await getTranslations({ locale, namespace: "storefront.bestSellers" });
  const title =
    page === 1
      ? t("title")
      : t("pageTitle", { title: t("title"), page: formatNumber(page, locale) });
  return {
    title,
    description: t("description"),
    openGraph: { title, description: t("description") },
  };
}

export default async function BestSellersPage({ params, searchParams }: Props) {
  const [{ locale }, { page: query }] = await Promise.all([params, searchParams]);
  const page = readPage(query);
  if (!isLocale(locale) || !page) notFound();
  setRequestLocale(locale);

  const [list, t] = await Promise.all([
    getBestSellers(locale, page),
    getTranslations({ locale, namespace: "storefront" }),
  ]);
  const last = Math.max(1, Math.ceil(list.total / list.pageSize));
  if (page > last) notFound();
  const path = `/${locale}/best-sellers`;

  return (
    <div className="mx-auto grid max-w-max grid-cols-1 gap-8 px-4 pt-8 pb-16 md:px-6 lg:pb-24">
      <Breadcrumbs
        items={[{ label: t("nav.home"), href: `/${locale}` }, { label: t("bestSellers.title") }]}
      />
      <header className="grid gap-2">
        <h1 className="font-display text-display-lg wrap-anywhere text-ink-heading">
          {t("bestSellers.title")}
        </h1>
        <p className="max-w-140 wrap-anywhere md:text-body-lg">{t("bestSellers.lead")}</p>
      </header>
      {list.items.length ? (
        <>
          <ul className="grid grid-cols-2 gap-3 md:grid-cols-3 md:gap-5 lg:grid-cols-4 lg:gap-6">
            {list.items.map((product) => (
              <li key={product.id} className="min-w-0 wrap-anywhere">
                <StoreProductCard product={product} locale={locale} headingLevel={2} />
              </li>
            ))}
          </ul>
          <PageLinks locale={locale} page={page} last={last} path={path} />
        </>
      ) : (
        <section className="grid justify-items-center gap-4 rounded-xl bg-surface-sunken px-6 py-16 text-center">
          <h2 className="font-display text-heading-2 text-ink-heading">{t("bestSellers.empty")}</h2>
          <p className="max-w-115">{t("bestSellers.emptyLead")}</p>
          <Button href={`/${locale}/new`} prefetch={false} size="lg">
            {t("home.shop")}
          </Button>
        </section>
      )}
    </div>
  );
}
