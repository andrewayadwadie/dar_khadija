import { createHash } from "node:crypto";
import { formatNumber, type Locale } from "@dar-khadija/i18n";
import appleIcon from "@dar-khadija/ui/icons/apple-touch-icon.png";
import favicon from "@dar-khadija/ui/icons/favicon.png";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { isPolicyKey, pagePath } from "./tags";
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
    image: seoDefaults.imageUrl ?? "/share.jpg",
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

export const absoluteUrl = (path: string) =>
  new URL(path, siteAddress() ?? "http://localhost:3000").href;

function alternatesFor(locale: Locale, path: string) {
  const address = (language: Locale) => `/${language}${path}`;
  return {
    canonical: address(locale),
    languages: { ar: address("ar"), en: address("en"), "x-default": address("ar") },
  };
}

/** Only the version travels in a preview URL. The route chooses the picture from the catalogue. */
function preview(kind: "product" | "category", slug: string, source: string) {
  const version = createHash("sha256").update(source).digest("hex").slice(0, 16);
  return `/api/share-image/${kind}/${slug}?v=${version}`;
}

export async function createHomeMetadata(locale: Locale): Promise<Metadata> {
  const { siteName, title, description, image } = await defaults(locale);
  const alternates = alternatesFor(locale, "");
  return {
    alternates,
    openGraph: {
      type: "website",
      siteName,
      locale,
      title,
      description,
      url: alternates.canonical,
      images: image,
    },
  };
}

/** What every page starts from; a page only adds its own title and description. */
export async function createMetadata(locale: Locale): Promise<Metadata> {
  const { siteName, template, title, description, image } = await defaults(locale);
  return {
    metadataBase: siteAddress() ?? new URL("http://localhost:3000"),
    twitter: { card: "summary_large_image" },
    title: { default: title, template },
    description,
    icons: { icon: favicon.src, apple: appleIcon.src },
    openGraph: {
      type: "website",
      siteName,
      locale,
      title: { default: title, template },
      description,
      images: image,
    },
  };
}

/** For a page from the dashboard. What it leaves empty comes from the store's defaults. */
export async function createPageMetadata(page: PublicPage, locale: Locale): Promise<Metadata> {
  const { siteName, description: fallback, image } = await defaults(locale);
  const alternates = alternatesFor(locale, pagePath(isPolicyKey(page.key) ? page.key : "about"));
  // A title written for search engines is complete as it is; the page's own gets the store's name.
  const title = page.seoTitle ? { absolute: page.seoTitle } : page.title;
  const description = page.seoDescription ?? fallback;
  return {
    title,
    description,
    alternates,
    // It replaces the whole openGraph of the layout.
    openGraph: {
      type: "website",
      siteName,
      locale,
      url: alternates.canonical,
      title: page.seoTitle ?? page.title,
      description,
      images: page.heroImageUrl ?? image,
    },
  };
}

export async function createProductMetadata(
  product: Pick<ProductDetailView, "slug" | "name" | "shortDescription" | "seo" | "images">,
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
      images: preview("product", product.slug, product.images[0]?.url ?? image),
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
    categoryImage,
    filtered = false,
  }: {
    title: string;
    seoTitle?: string | null;
    description?: string | null;
    /** The address after the language, such as /c/abayas. */
    path: string;
    page: number;
    categoryImage?: string | null;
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
  const alternates = alternatesFor(locale, path + (page > 1 && !filtered ? `?page=${page}` : ""));
  const text = description ?? fallback;
  return {
    // As for pages from the dashboard: a title written for search engines is complete as it is.
    title: seoTitle ? { absolute: numbered(seoTitle) } : numbered(title),
    description: text,
    robots: filtered ? { index: false, follow: true } : undefined,
    alternates,
    openGraph: {
      type: "website",
      siteName,
      locale,
      url: alternates.canonical,
      title: numbered(seoTitle ?? title),
      description: text,
      images: path.startsWith("/c/")
        ? preview("category", path.slice(3), categoryImage ?? image)
        : image,
    },
  };
}
