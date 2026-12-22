import { formatNumber, type Locale, locales } from "@dar-khadija/i18n";
import appleIcon from "@dar-khadija/ui/icons/apple-touch-icon.png";
import favicon from "@dar-khadija/ui/icons/favicon.png";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { getPublicSettings, type ProductDetailView, type PublicPage } from "./api";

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

/**
 * The storefront's public address, such as https://darkhadija.com, for canonical and language links. Set it
 * wherever the site is served; without it Next.js writes them for http://localhost:3000.
 */
export function siteAddress() {
  const address = process.env.SITE_URL;
  return address ? new URL(address) : undefined;
}

/** What every page starts from; a page only adds its own title and description. */
export async function createMetadata(locale: Locale): Promise<Metadata> {
  const { siteName, template, title, description, image } = await defaults(locale);
  return {
    metadataBase: siteAddress(),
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

export async function createProductMetadata(
  product: Pick<ProductDetailView, "name" | "shortDescription" | "seo" | "images">,
  locale: Locale,
): Promise<Metadata> {
  const { siteName, description: fallback, image } = await defaults(locale);
  const { title: seoTitle, description: seoDescription, alternates } = product.seo;
  const canonical = alternates[locale];
  const description = seoDescription ?? product.shortDescription ?? fallback;
  return {
    metadataBase: siteAddress() ?? new URL("http://localhost:3000"),
    title: seoTitle ? { absolute: seoTitle } : product.name,
    description,
    alternates: { canonical, languages: { ...alternates, "x-default": alternates.ar } },
    openGraph: {
      type: "website",
      siteName,
      locale,
      url: canonical,
      title: seoTitle ?? product.name,
      description,
      images: product.images[0]?.url ?? image ?? undefined,
    },
  };
}

/**
 * A category, /new or /best-sellers (006 FR-007). From page 2 on the title names the page, and each page
 * is its own canonical address, since it holds every card before it too.
 */
export async function createListingMetadata(
  locale: Locale,
  {
    title,
    seoTitle,
    description,
    path,
    page,
    filtered = false,
  }: {
    title: string;
    seoTitle?: string | null;
    description?: string | null;
    /** The address after the language, such as /c/abayas. */
    path: string;
    page: number;
    /** Some of the list, in one of endless ways: search engines get the whole list's address instead. */
    filtered?: boolean;
  },
): Promise<Metadata> {
  const [{ siteName, description: fallback, image }, t] = await Promise.all([
    defaults(locale),
    getTranslations({ locale, namespace: "storefront.listing" }),
  ]);
  const numbered = (name: string) =>
    page === 1 ? name : t("pageTitle", { title: name, page: formatNumber(page, locale) });
  const address = (language: Locale) =>
    `/${language}${path}${page > 1 && !filtered ? `?page=${page}` : ""}`;
  const text = description ?? fallback;
  return {
    // As for pages from the dashboard: a title written for search engines is complete as it is.
    title: seoTitle ? { absolute: numbered(seoTitle) } : numbered(title),
    description: text,
    robots: filtered ? { index: false, follow: true } : undefined,
    alternates: {
      canonical: address(locale),
      languages: {
        ...Object.fromEntries(locales.map((language) => [language, address(language)])),
        "x-default": address("ar"),
      },
    },
    openGraph: {
      type: "website",
      siteName,
      locale,
      url: address(locale),
      title: numbered(seoTitle ?? title),
      description: text,
      images: image ?? undefined,
    },
  };
}
