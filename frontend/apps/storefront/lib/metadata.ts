import type { Locale } from "@dar-khadija/i18n";
import appleIcon from "@dar-khadija/ui/icons/apple-touch-icon.png";
import favicon from "@dar-khadija/ui/icons/favicon.png";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { getPublicSettings, type PublicPage } from "./api";

/** The store's own title, description and sharing picture, or the texts that come with the site. */
async function defaults(locale: Locale) {
  const [t, { brandName, seoDefaults }] = await Promise.all([
    getTranslations({ locale, namespace: "storefront.meta" }),
    getPublicSettings(locale),
  ]);
  return {
    siteName: brandName,
    template: t("template"),
    title: seoDefaults.title ?? t("title"),
    description: seoDefaults.description ?? t("description"),
    image: seoDefaults.imageUrl,
  };
}

/** What every page starts from; a page only adds its own title and description. */
export async function createMetadata(locale: Locale): Promise<Metadata> {
  const { siteName, template, title, description, image } = await defaults(locale);
  return {
    title: { default: title, template },
    description,
    icons: { icon: favicon.src, apple: appleIcon.src },
    openGraph: {
      type: "website",
      siteName,
      locale,
      title: { default: title, template },
      description,
      images: image ?? undefined,
    },
  };
}

/** For a page from the dashboard. What it leaves empty comes from the store's defaults. */
export async function createPageMetadata(page: PublicPage, locale: Locale): Promise<Metadata> {
  const { siteName, description: fallback, image } = await defaults(locale);
  // A title written for search engines is complete as it is; the page's own gets the store's name.
  const title = page.seoTitle ? { absolute: page.seoTitle } : page.title;
  const description = page.seoDescription ?? fallback;
  return {
    title,
    description,
    // It replaces the whole openGraph of the layout.
    openGraph: {
      type: "website",
      siteName,
      locale,
      title: page.seoTitle ?? page.title,
      description,
      images: page.heroImageUrl ?? image ?? undefined,
    },
  };
}
