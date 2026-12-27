import { BreadcrumbJsonLd } from "@/lib/seo/jsonld";
import { isLocale } from "@dar-khadija/i18n";
import { Button } from "@dar-khadija/ui";
import logoMark from "@dar-khadija/ui/brand/logo-mark-on-white.png";
import pattern from "@dar-khadija/ui/brand/pattern-background.png";
import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import Image from "next/image";
import { notFound } from "next/navigation";
import { RichContent } from "@/components/RichContent";
import { StoredImage } from "@/components/StoredImage";
import { getPublicPage } from "@/lib/api";
import { createPageMetadata } from "@/lib/metadata";
import { readSections, takeLead } from "@/lib/rich-content";

type Props = PageProps<"/[locale]/about">;

/** REFRESH_SECONDS in lib/api.ts. Next.js reads only a number written here. */
export const revalidate = 25;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const page = isLocale(locale) && (await getPublicPage("about", locale));
  return page ? createPageMetadata(page, locale) : {};
}

export default async function AboutPage({ params }: Props) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  setRequestLocale(locale);
  const page = await getPublicPage("about", locale);
  if (!page) notFound();

  const t = await getTranslations({ locale, namespace: "storefront" });
  const [lead, sections] = takeLead(readSections(page.bodyHtml));

  return (
    <article className="mx-auto grid max-w-max grid-cols-1 gap-16 px-4 py-8 md:px-6 lg:gap-20 lg:pb-20">
      <BreadcrumbJsonLd
        items={[
          { label: t("nav.home"), href: `/${locale}` },
          { label: page.title, href: `/${locale}/about` },
        ]}
      />
      <header className="relative isolate overflow-hidden rounded-xl bg-surface-brand">
        <Image
          src={pattern}
          alt=""
          fill
          sizes="100vw"
          className="-z-1 object-cover opacity-15 dark:opacity-5"
        />
        <div className="grid items-center gap-10 px-6 py-12 md:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] md:px-14 md:py-16">
          <div className="grid justify-items-start gap-5">
            <p className="text-label text-accent-text">{t("footer.about")}</p>
            <h1 className="font-display text-display-lg wrap-anywhere text-ink-heading">
              {page.title}
            </h1>
            {lead && <p className="max-w-140 text-body-lg wrap-anywhere">{lead}</p>}
            <div className="flex flex-wrap gap-3">
              <Button size="lg" href={`/${locale}/new`}>
                {t("page.shop")}
              </Button>
              <Button size="lg" variant="outline" href={`/${locale}/contact`}>
                {t("footer.contact")}
              </Button>
            </div>
          </div>
          {page.heroImageUrl ? (
            <div className="relative aspect-[1200/630] w-full overflow-hidden rounded-lg shadow-lg md:aspect-[4/5]">
              <StoredImage
                src={page.heroImageUrl}
                alt=""
                fill
                preload
                sizes="(min-width: 768px) 40vw, 100vw"
                className="object-cover"
              />
            </div>
          ) : (
            <Image
              src={logoMark}
              alt=""
              className="h-auto w-57 justify-self-center rounded-lg shadow-lg max-md:hidden"
            />
          )}
        </div>
      </header>
      <RichContent sections={sections} look="story" />
    </article>
  );
}
