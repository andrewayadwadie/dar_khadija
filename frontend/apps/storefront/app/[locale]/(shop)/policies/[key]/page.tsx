import { BreadcrumbJsonLd } from "@/lib/seo/jsonld";
import { formatDate, isLocale } from "@dar-khadija/i18n";
import { Reveal } from "@dar-khadija/motion";
import { Breadcrumbs, cx } from "@dar-khadija/ui";
import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AskOnWhatsApp } from "@/components/AskOnWhatsApp";
import { RichContent } from "@/components/RichContent";
import { StoredImage } from "@/components/StoredImage";
import { getPublicPage, getPublicSettings } from "@/lib/api";
import { createPageMetadata } from "@/lib/metadata";
import { readSections } from "@/lib/rich-content";
import { isPolicyKey, pagePath, policyKeys } from "@/lib/tags";

type Props = PageProps<"/[locale]/policies/[key]">;

/** REFRESH_SECONDS in lib/api.ts. Next.js reads only a number written here. */
export const revalidate = 25;

export const generateStaticParams = () => policyKeys.map((key) => ({ key }));

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale, key } = await params;
  const page = isLocale(locale) && isPolicyKey(key) && (await getPublicPage(key, locale));
  return page ? createPageMetadata(page, locale) : {};
}

export default async function PolicyPage({ params }: Props) {
  const { locale, key } = await params;
  // The about page has its own address, and would otherwise have two.
  if (!isLocale(locale) || !isPolicyKey(key)) notFound();
  setRequestLocale(locale);
  const page = await getPublicPage(key, locale);
  if (!page) notFound();

  const [t, settings] = await Promise.all([
    getTranslations({ locale, namespace: "storefront" }),
    getPublicSettings(locale),
  ]);
  const others = policyKeys.filter(
    (each) => each === key || settings.publishedPages.includes(each),
  );

  return (
    <div className="mx-auto grid max-w-max grid-cols-1 gap-8 px-4 pt-8 pb-16 md:px-6 lg:pb-24">
      <BreadcrumbJsonLd
        items={[
          { label: t("nav.home"), href: `/${locale}` },
          { label: page.title, href: `/${locale}${pagePath(key)}` },
        ]}
      />
      <Breadcrumbs
        items={[{ label: t("nav.home"), href: `/${locale}` }, { label: t(`footer.${key}`) }]}
      />
      <div className="grid grid-cols-1 items-start gap-10 lg:grid-cols-[17.5rem_minmax(0,1fr)] lg:gap-12">
        {others.length > 1 && (
          <nav
            aria-label={t("footer.policies")}
            className="rounded-lg border border-line bg-surface-raised p-3 max-lg:order-last"
          >
            <ul className="grid gap-1">
              {others.map((each) => (
                <li key={each}>
                  <Link
                    href={`/${locale}${pagePath(each)}`}
                    aria-current={each === key ? "page" : undefined}
                    className={cx(
                      "flex min-h-12 items-center rounded-pill px-4 text-label transition-colors",
                      each === key
                        ? "bg-accent-soft font-semibold text-accent-text"
                        : "text-ink hover:bg-surface-sunken",
                    )}
                  >
                    {t(`footer.${each}`)}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        )}
        <div className="grid w-full max-w-190 grid-cols-1 gap-10 lg:col-start-2">
          <article className="grid grid-cols-1 gap-6">
            <header className="grid gap-2">
              <h1 className="font-display text-heading-1 wrap-anywhere text-ink-heading md:text-display-lg">
                {page.title}
              </h1>
              <p className="text-body-sm text-ink-muted">
                {t("page.updated", { date: formatDate(page.publishedAt, locale) })}
              </p>
            </header>
            {page.heroImageUrl && (
              <div className="relative aspect-[1200/630] w-full overflow-hidden rounded-xl">
                <StoredImage
                  src={page.heroImageUrl}
                  alt=""
                  fill
                  preload
                  sizes="(min-width: 1024px) 760px, 100vw"
                  className="object-cover"
                />
              </div>
            )}
            <RichContent sections={readSections(page.bodyHtml)} look="text" />
          </article>
          {settings.whatsApp && (
            <Reveal>
              <AskOnWhatsApp
                title={t("page.helpTitle")}
                lead={t("page.helpLead")}
                action={t("page.helpAction")}
                phone={settings.whatsApp}
              />
            </Reveal>
          )}
        </div>
      </div>
    </div>
  );
}
