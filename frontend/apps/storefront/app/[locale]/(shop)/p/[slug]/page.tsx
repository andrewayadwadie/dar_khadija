import { isLocale } from "@dar-khadija/i18n";
import { Reveal } from "@dar-khadija/motion";
import { Breadcrumbs } from "@dar-khadija/ui";
import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { notFound, permanentRedirect } from "next/navigation";
import { NuqsAdapter } from "nuqs/adapters/next/app";
import { getProduct, getPublicSettings } from "@/lib/api";
import { createProductMetadata, siteAddress } from "@/lib/metadata";
import { AddToBag } from "./_components/AddToBag";
import { DetailsTabs } from "./_components/DetailsTabs";
import { Gallery } from "./_components/Gallery";
import { LiveProductSelectionProvider } from "./_components/LiveProductSelectionProvider";
import { ProductInfo } from "./_components/ProductInfo";
import { ProductJsonLd } from "./_components/ProductJsonLd";
import { ProductMessages } from "./_components/ProductMessages";
import { ProductTags } from "./_components/ProductTags";
import { RateProduct } from "./_components/RateProduct";
import { RecentlyViewed } from "./_components/RecentlyViewed";
import { ShareButton } from "./_components/ShareButton";
import { SimilarProducts } from "./_components/SimilarProducts";
import { SizeGuideDrawer } from "./_components/SizeGuideDrawer";
import { VariantSelector } from "./_components/VariantSelector";

type Props = PageProps<"/[locale]/p/[slug]">;
type Search = Awaited<Props["searchParams"]>;

/** REFRESH_SECONDS in lib/api.ts. Next.js reads only a number written here. */
export const revalidate = 25;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale, slug } = await params;
  if (!isLocale(locale)) return {};
  const product = (await getProduct(locale, slug))?.product;
  return product ? createProductMetadata(product, locale) : {};
}

/** The same choice of colour and size on the current address, for an old slug. */
function withQuery(path: string, search: Search) {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(search))
    for (const each of [value ?? []].flat()) query.append(key, each);
  const text = query.toString();
  return text ? `${path}?${text}` : path;
}

/**
 * The product page (007). Drawn on the server from one read; the stories add their client parts to the
 * two columns: the gallery at inline-start, and the choice of colour and size, Add to bag and the details
 * at inline-end. On a phone the columns stack, pictures first.
 */
export default async function ProductPage({ params, searchParams }: Props) {
  const [{ locale, slug }, search] = await Promise.all([params, searchParams]);
  if (!isLocale(locale)) notFound();
  setRequestLocale(locale);

  const answer = await getProduct(locale, slug);
  if (answer?.redirectTo) permanentRedirect(withQuery(`/${locale}/p/${answer.redirectTo}`, search));
  const product = answer?.product;
  if (!product) notFound();

  const [t, details, settings] = await Promise.all([
    getTranslations({ locale, namespace: "storefront" }),
    getTranslations({ locale, namespace: "storefront.product.details" }),
    getPublicSettings(locale),
  ]);
  const canonicalPath = product.seo.alternates[locale];
  const base = siteAddress();
  const canonicalUrl = base ? new URL(canonicalPath, base).href : canonicalPath;
  const breadcrumbs = [
    { label: t("nav.home"), href: `/${locale}` },
    ...product.breadcrumbs.map((crumb) => ({
      label: crumb.name,
      href: `/${locale}/c/${crumb.slug}`,
    })),
  ];

  return (
    <div className="mx-auto grid max-w-max grid-cols-1 gap-6 px-4 pt-6 pb-16 md:gap-8 md:px-6 md:pt-8 lg:pb-24">
      <ProductJsonLd
        brand={settings.brandName}
        product={product}
        locale={locale}
        breadcrumbs={breadcrumbs}
      />
      <Breadcrumbs locale={locale} items={[...breadcrumbs, { label: product.name }]} />
      {/* The choice of colour and size is shared by both columns: the gallery follows the colour (US3). */}
      <NuqsAdapter>
        <ProductMessages locale={locale}>
          <LiveProductSelectionProvider
            key={product.id}
            productId={product.id}
            locale={locale}
            colors={product.colors}
            sizes={product.sizes}
            rows={product.variants}
          >
            <div className="grid grid-cols-1 items-start gap-8 md:grid-cols-2 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] lg:gap-12">
              {/* The fixed 3:4 frame keeps the layout still while the pictures load. */}
              <section aria-label={t("product.gallery")} className="min-w-0">
                <Gallery
                  locale={locale}
                  product={{
                    name: product.name,
                    images: product.images,
                    videoUrl: product.videoUrl,
                  }}
                />
              </section>
              <div className="grid min-w-0 gap-6 md:sticky md:top-24">
                <ProductInfo locale={locale} product={product} />
                <VariantSelector
                  locale={locale}
                  sizeGuide={
                    product.sizeGuide ? <SizeGuideDrawer guide={product.sizeGuide} /> : undefined
                  }
                />
                {/* On a phone, a sticky bar repeats it once it scrolls away (US7). */}
                <AddToBag
                  name={product.name}
                  price={{
                    locale,
                    amount: product.price,
                    compareAt: product.compareAtPrice ?? undefined,
                  }}
                />
                {/* Two parts: on a tablet only the first is on screen at first, and must not wait for the tall one. */}
                <div className="grid min-w-0 gap-5">
                  <Reveal className="grid min-w-0 gap-5">
                    <ShareButton canonicalUrl={canonicalUrl} locale={locale} name={product.name} />
                    <ProductTags locale={locale} tags={product.tags} label={t("product.tags")} />
                  </Reveal>
                  <Reveal className="min-w-0">
                    <DetailsTabs product={product} locale={locale} t={details} />
                  </Reveal>
                </div>
              </div>
            </div>
          </LiveProductSelectionProvider>
          <RateProduct locale={locale} productId={product.id} rating={product.rating} />
          {/* Under the columns (US6). The cards' browser parts use the same messages. */}
          <SimilarProducts locale={locale} productId={product.id} slug={product.slug} />
          <RecentlyViewed key={product.id} productId={product.id} locale={locale} />
        </ProductMessages>
      </NuqsAdapter>
    </div>
  );
}
