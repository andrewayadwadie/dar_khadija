import { isLocale } from "@dar-khadija/i18n";
import { Breadcrumbs } from "@dar-khadija/ui";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { notFound, permanentRedirect } from "next/navigation";
import { StoredImage } from "@/components/StoredImage";
import { getProduct } from "@/lib/api";
import { AddToBag } from "./_components/AddToBag";
import { LiveProductSelectionProvider } from "./_components/LiveProductSelectionProvider";
import { ProductInfo } from "./_components/ProductInfo";
import { ProductMessages } from "./_components/ProductMessages";
import { VariantSelector } from "./_components/VariantSelector";

type Props = PageProps<"/[locale]/p/[slug]">;
type Search = Awaited<Props["searchParams"]>;

/** REFRESH_SECONDS in lib/api.ts. Next.js reads only a number written here. */
export const revalidate = 25;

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

  const t = await getTranslations({ locale, namespace: "storefront" });
  const cover = product.images[0];

  return (
    <div className="mx-auto grid max-w-max grid-cols-1 gap-6 px-4 pt-6 pb-16 md:gap-8 md:px-6 md:pt-8 lg:pb-24">
      <Breadcrumbs
        locale={locale}
        items={[
          { label: t("nav.home"), href: `/${locale}` },
          ...product.breadcrumbs.map((crumb) => ({
            label: crumb.name,
            href: `/${locale}/c/${crumb.slug}`,
          })),
          { label: product.name },
        ]}
      />
      {/* The choice of colour and size is shared by both columns: the gallery follows the colour (US3). */}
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
            {/* The gallery (US3) replaces the cover. The fixed 3:4 box keeps the layout still while it loads. */}
            <section aria-label={t("product.gallery")} className="min-w-0">
              <div className="relative aspect-[3/4] overflow-hidden rounded-lg bg-surface-sunken">
                {cover && (
                  <StoredImage
                    data-product-cover
                    src={cover.url}
                    alt={cover.alt ?? product.name}
                    fill
                    priority
                    sizes="(min-width: 1024px) 58vw, (min-width: 768px) 50vw, 100vw"
                    placeholder={cover.lqip ? "blur" : "empty"}
                    blurDataURL={cover.lqip || undefined}
                    className="object-cover"
                  />
                )}
              </div>
            </section>
            <div className="grid min-w-0 gap-6 md:sticky md:top-24">
              <ProductInfo locale={locale} product={product} />
              <VariantSelector locale={locale} />
              <AddToBag />
              {/* Details, size guide, delivery and returns, tags and Share (US4) follow them. */}
            </div>
          </div>
        </LiveProductSelectionProvider>
      </ProductMessages>
      {/* Similar products and Recently viewed (US6) go under the columns. */}
    </div>
  );
}
