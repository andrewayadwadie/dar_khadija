import { ApiError, type components, createApi } from "@dar-khadija/api-client";
import type { Locale } from "@dar-khadija/i18n";
import { getTranslations } from "next-intl/server";
import { headers } from "next/headers";
import { cache } from "react";
import {
  facetsQuery,
  isOneOfMany,
  LISTING_PAGE_SIZE,
  listingQuery,
  type ListQuery,
  type ProductCardView,
  type ProductFacets,
  type ProductPage,
  type ProductQuery,
} from "./listing";
import { type PublicReviews, REVIEWS_PAGE_SIZE, reviewsQuery, type Stars } from "./reviews";
import { type PageKey, pageKeys, type Tag } from "./tags";

export type PublicSettings = components["schemas"]["PublicSettings"];
export type PublicPage = components["schemas"]["PublicPage"];

/**
 * How long a copy is kept when the API's call is lost. The fetch and the page each keep theirs this long,
 * so a lost call can cost twice this: 25 keeps it under the minute that FR-010 allows (measured in
 * specs/003-site-settings-content/quickstart.md). Pages with their own `revalidate` use the same number.
 */
const REFRESH_SECONDS = 25;

const TIME_LIMIT_MS = 5_000;

/** The API of a developer's machine, the same default as in gen:api. */
const DEFAULT_ADDRESS = "https://localhost:7001";

/**
 * For pages drawn on the server. Next.js keeps each answer under its tags, and /api/revalidate clears it.
 * The options go to fetch here, because the typed client drops those it does not know.
 */
function api(...tags: Tag[]) {
  return createApi(process.env.API_URL || DEFAULT_ADDRESS, (request) =>
    fetch(request, {
      next: { tags, revalidate: REFRESH_SECONDS },
      signal: AbortSignal.timeout(TIME_LIMIT_MS),
    }),
  );
}

/** Both names are fixed by the API (SearchRateLimit.cs). */
const SHOPPER_HEADER = "X-Dk-Shopper-Address";
const SECRET_HEADER = "X-Dk-Storefront-Secret";

let toldAboutAddress = false;

/**
 * Who the page is being drawn for. The API limits searches per shopper (008 FR-010), but these calls come
 * from this server, so it names her address and proves itself with the secret both already share. The
 * address is read only from the header that the host sets, named in SHOPPER_ADDRESS_HEADER: a browser can
 * write any other. Without that setting nobody is named, and all of these calls share one limit.
 */
async function shopperHeaders(): Promise<Record<string, string>> {
  const name = process.env.SHOPPER_ADDRESS_HEADER;
  const secret = process.env.REVALIDATION_SECRET;
  if (!name || !secret) {
    if (!toldAboutAddress) {
      toldAboutAddress = true;
      console.warn(
        "SHOPPER_ADDRESS_HEADER or REVALIDATION_SECRET is not set: searches drawn on the server share one limit.",
      );
    }
    return {};
  }
  const address = (await headers()).get(name)?.trim();
  return address ? { [SHOPPER_HEADER]: address, [SECRET_HEADER]: secret } : {};
}

/**
 * For what one shopper typed or chose: asked again every time, because Next.js would otherwise keep a copy
 * of every text anyone makes up. The API keeps its own for a few minutes.
 */
async function shopperApi() {
  const shopper = await shopperHeaders();
  return createApi(process.env.API_URL || DEFAULT_ADDRESS, (request) => {
    for (const [name, value] of Object.entries(shopper)) request.headers.set(name, value);
    return fetch(request, { cache: "no-store", signal: AbortSignal.timeout(TIME_LIMIT_MS) });
  });
}

const lastGood = new Map<Locale, PublicSettings>();

const emptySettings = (locale: Locale): PublicSettings => ({
  brandName: locale === "en" ? "Dar Khadija" : "دار خديجة",
  whatsApp: null,
  phones: [],
  address: null,
  mapUrl: null,
  workingHours: null,
  socialLinks: [],
  publishedPages: [],
  announcement: null,
  freeShippingThreshold: null,
  lowStockThreshold: 5,
  seoDefaults: { title: null, description: null, imageUrl: null },
});

/**
 * Contact details and social links. Never throws: without an API, as when CI builds, they are empty, and
 * when a refresh fails the last good copy stays.
 */
export async function getPublicSettings(locale: Locale): Promise<PublicSettings> {
  try {
    // In the address and not in a header, so each language has its own copy in every cache.
    const { data } = await api("settings").GET("/api/v1/settings/public", {
      params: { query: { lang: locale } },
    });
    if (data) {
      lastGood.set(locale, data);
      return data;
    }
  } catch (error) {
    console.error(
      "The settings could not be read:",
      error instanceof Error ? error.message : error,
    );
  }
  return lastGood.get(locale) ?? emptySettings(locale);
}

const lastGoodCategories = new Map<Locale, components["schemas"]["PublicCategory"][]>();

export async function getCategories(locale: Locale) {
  try {
    const { data } = await api("catalog").GET("/api/v1/categories", {
      params: { query: { lang: locale } },
    });
    if (Array.isArray(data)) {
      lastGoodCategories.set(locale, data);
      return data;
    }
  } catch (error) {
    console.error(
      "The categories could not be read:",
      error instanceof Error ? error.message : error,
    );
  }
  return lastGoodCategories.get(locale) ?? [];
}

/** Null: it was not published at that time. */
const lastGoodPages = new Map<string, PublicPage | null>();

/**
 * The published version of a page, or null when there has never been one. Throws when that is not known:
 * Next.js then keeps showing what it has, and an outage does not turn a page into "not found".
 */
export const getPublicPage = cache(
  async (key: PageKey, locale: Locale): Promise<PublicPage | null> => {
    const name = `${locale}/${key}`;
    try {
      const { data } = await api(`content:${key}`).GET("/api/v1/pages/{key}", {
        params: { path: { key }, query: { lang: locale } },
      });
      if (!data) throw new Error("The API sent no page.");
      lastGoodPages.set(name, data);
      return data;
    } catch (error) {
      if (error instanceof ApiError && error.code === "PAGE_NOT_FOUND") {
        lastGoodPages.set(name, null);
        return null;
      }
      const known = lastGoodPages.get(name);
      if (known !== undefined) return known;
      // CI builds without an API. Such a page is asked for again within a minute.
      if (process.env.NEXT_PHASE === "phase-production-build") return null;
      throw error;
    }
  },
);

export type HomeView = components["schemas"]["HomeView"];
export type HomeSectionContent = components["schemas"]["HomeSectionContent"];

const lastGoodHome = new Map<Locale, HomeView>();

export async function getHome(locale: Locale): Promise<HomeView> {
  try {
    const { data } = await api("home", "catalog", "best-sellers", "settings").GET("/api/v1/home", {
      params: { query: { lang: locale } },
    });
    if (Array.isArray(data?.sections)) {
      lastGoodHome.set(locale, data);
      return data;
    }
  } catch (error) {
    console.error(
      "The home page could not be read:",
      error instanceof Error ? error.message : error,
    );
  }
  const known = lastGoodHome.get(locale);
  if (known) return known;

  const t = await getTranslations({ locale, namespace: "storefront.home" });
  return {
    sections: [
      {
        type: "Hero",
        title: t("title"),
        subtitle: t("lead"),
        imageUrl: null,
        buttonText: t("shop"),
        buttonLink: "/new",
      },
    ],
  };
}

export type CategoryPageAnswer = components["schemas"]["CategoryPageAnswer"];
export type CategoryPageView = components["schemas"]["CategoryPageView"];
export {
  LISTING_PAGE_SIZE,
  type ProductCardView,
  type ProductFacets,
  type ProductPage,
  type ProductQuery,
  type ProductSort,
} from "./listing";

const emptyPage = (): ProductPage => ({
  items: [],
  page: 1,
  pageSize: LISTING_PAGE_SIZE,
  total: 0,
  didYouMean: null,
  tagName: null,
});

/** Not found, or not a slug at all: either way the shopper sees the 404 page. */
const isMissing = (error: unknown, code: string) =>
  error instanceof ApiError && (error.code === code || error.code === "VALIDATION_FAILED");

/** Only answers that were found: an address anyone can make up must never grow these. */
const lastGoodCategoryPages = new Map<string, CategoryPageAnswer>();

/**
 * The top of a category page, or `{ redirectTo }` for an old slug. Null when there is no such visible
 * category. Throws when that is not known, so an outage never turns a category into "not found". The
 * answer carries no id before it is read, and every category change sends `catalog`, so that tag is enough.
 */
export const getCategoryPage = cache(
  async (locale: Locale, slug: string): Promise<CategoryPageAnswer | null> => {
    const name = `${locale}/${slug}`;
    try {
      const { data } = await api("catalog").GET("/api/v1/categories/{slug}", {
        params: { path: { slug }, query: { lang: locale } },
      });
      if (!data || (!data.category && !data.redirectTo))
        throw new Error("The API sent no category.");
      lastGoodCategoryPages.set(name, data);
      return data;
    } catch (error) {
      if (isMissing(error, "CATEGORY_NOT_FOUND")) {
        lastGoodCategoryPages.delete(name);
        return null;
      }
      const known = lastGoodCategoryPages.get(name);
      if (known !== undefined) return known;
      if (process.env.NEXT_PHASE === "phase-production-build") return null;
      throw error;
    }
  },
);

export type ProductDetailAnswer = components["schemas"]["ProductDetailAnswer"];
export type ProductDetailView = components["schemas"]["ProductDetailView"];

/** Only answers that were found, as for category pages. */
const lastGoodProductPages = new Map<string, ProductDetailAnswer>();

/**
 * A product's page, or `{ redirectTo }` for an old slug (007). Always read through the qualified by-slug
 * route, so slugs such as best-sellers and cards reach the product and not the lists. Null when there is no
 * such visible product; throws when that is not known. The answer carries no id before it is read, and
 * every product change sends `catalog`, so that tag is enough; stock is refreshed in the browser.
 */
export const getProduct = cache(
  async (locale: Locale, slug: string): Promise<ProductDetailAnswer | null> => {
    const name = `${locale}/${slug}`;
    try {
      const { data } = await api("catalog", "settings").GET("/api/v1/products/by-slug/{slug}", {
        params: { path: { slug }, query: { lang: locale } },
      });
      if (!data || (!data.product && !data.redirectTo)) throw new Error("The API sent no product.");
      lastGoodProductPages.set(name, data);
      return data;
    } catch (error) {
      if (isMissing(error, "PRODUCT_NOT_FOUND")) {
        lastGoodProductPages.delete(name);
        return null;
      }
      const known = lastGoodProductPages.get(name);
      if (known !== undefined) return known;
      if (process.env.NEXT_PHASE === "phase-production-build") return null;
      throw error;
    }
  },
);

const lastGoodSimilar = new Map<string, ProductCardView[]>();

/**
 * "You may also like" under a product (007 US6). Never throws: the row is extra, so without an answer it is
 * the last good copy or empty, and the page still draws.
 */
export const getSimilarProducts = cache(
  async (locale: Locale, id: number, slug: string): Promise<ProductCardView[]> => {
    const name = `${locale}/${slug}`;
    try {
      const { data } = await api("catalog", "settings", `product:${id}`).GET(
        "/api/v1/products/{slug}/similar",
        { params: { path: { slug }, query: { lang: locale } } },
      );
      if (!Array.isArray(data)) throw new Error("The API sent no similar products.");
      lastGoodSimilar.set(name, data);
      return data;
    } catch (error) {
      if (isMissing(error, "PRODUCT_NOT_FOUND")) {
        lastGoodSimilar.delete(name);
        return [];
      }
      return lastGoodSimilar.get(name) ?? [];
    }
  },
);

const lastGoodReviews = new Map<string, PublicReviews>();

/**
 * One page of "What our customers say" (013). Throws when the API cannot say and there is no copy: the page
 * then says so itself.
 */
export const getReviews = cache(
  async (locale: Locale, stars: Stars | undefined, page: number): Promise<PublicReviews> => {
    const query = reviewsQuery(locale, stars, page);
    const name = JSON.stringify(query);
    try {
      const { data } = await api("reviews", "catalog").GET("/api/v1/reviews", {
        params: { query },
      });
      if (!Array.isArray(data?.items)) throw new Error("The API sent no reviews.");
      // As for products: a page past the end is empty, and anyone can make up its number.
      if (data.page === 1 || data.items.length > 0) lastGoodReviews.set(name, data);
      return data;
    } catch (error) {
      const known = lastGoodReviews.get(name);
      if (known !== undefined) return known;
      if (process.env.NEXT_PHASE === "phase-production-build")
        return {
          items: [],
          page: 1,
          pageSize: REVIEWS_PAGE_SIZE,
          total: 0,
          rating: { average: 0, count: 0 },
        };
      throw error;
    }
  },
);

const lastGoodProducts = new Map<string, ProductPage>();

/** Whether the API refused because this shopper searched too often. */
export const isRateLimited = (error: unknown) =>
  error instanceof ApiError && error.code === "RATE_LIMITED";

/** A list that depends on her text, a tag or drawer filters. No last good copy: there would be one per text. */
const readShopperProducts = cache(async (search: string): Promise<ProductPage | null> => {
  const query: ReturnType<typeof listingQuery> = JSON.parse(search);
  try {
    const { data } = await (await shopperApi()).GET("/api/v1/products", { params: { query } });
    if (!Array.isArray(data?.items)) throw new Error("The API sent no products.");
    return data;
  } catch (error) {
    if (isMissing(error, "CATEGORY_NOT_FOUND")) return null;
    throw error;
  }
});

const readFacets = cache(async (search: string): Promise<ProductFacets | null> => {
  const query: ReturnType<typeof facetsQuery> = JSON.parse(search);
  try {
    const { data } = await (await shopperApi()).GET("/api/v1/search/facets", { params: { query } });
    return data ?? null;
  } catch (error) {
    console.error("The filters could not be read:", error instanceof Error ? error.message : error);
    return null;
  }
});

/** The filters of a list with their names and counts. Never throws: null when the API cannot say. */
export const getFacets = (locale: Locale, query: ListQuery) =>
  readFacets(JSON.stringify(facetsQuery(locale, query)));

/** react's cache compares arguments by identity, so the query and tags arrive as text. */
const readProducts = cache(async (search: string, tags: string): Promise<ProductPage | null> => {
  const query: ReturnType<typeof listingQuery> = JSON.parse(search);
  try {
    const { data } = await api(...(tags.split(",") as Tag[])).GET("/api/v1/products", {
      params: { query },
    });
    if (!Array.isArray(data?.items)) throw new Error("The API sent no products.");
    // A page past the end is empty. Keep only pages a listing can draw, as for best sellers.
    if (data.page === 1 || data.items.length > 0) lastGoodProducts.set(search, data);
    return data;
  } catch (error) {
    if (isMissing(error, "CATEGORY_NOT_FOUND")) {
      lastGoodProducts.delete(search);
      return null;
    }
    const known = lastGoodProducts.get(search);
    if (known !== undefined) return known;
    if (process.env.NEXT_PHASE === "phase-production-build") return emptyPage();
    throw error;
  }
});

/**
 * One page of a category, /new, /best-sellers (006 FR-001, FR-008) or the search page (008). Null when the
 * category is not found; throws when the API cannot say, as getPublicPage does.
 */
export function getProducts(locale: Locale, query: ProductQuery): Promise<ProductPage | null> {
  const search = JSON.stringify(listingQuery(locale, query));
  if (isOneOfMany(query)) return readShopperProducts(search);
  const tags: Tag[] = ["catalog", "settings"];
  if (query.categoryId) tags.push(`category:${query.categoryId}`);
  if (query.collection === "best-sellers") tags.push("best-sellers");
  return readProducts(search, tags.join(","));
}

/** Never turn an API outage into an empty sitemap. */
export async function getSitemap() {
  const { data } = await api("catalog", ...pageKeys.map((key) => `content:${key}` as const)).GET(
    "/api/v1/seo/sitemap",
  );
  if (!data) throw new Error("The API sent no sitemap.");
  return data;
}

export async function getSitemapProducts(page: number) {
  const { data } = await api("catalog").GET("/api/v1/seo/sitemap/products", {
    params: { query: { page } },
  });
  if (!data) throw new Error("The API sent no product sitemap.");
  return data;
}

export async function isHealthy() {
  try {
    const response = await fetch(new URL("/health", process.env.API_URL || DEFAULT_ADDRESS), {
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(TIME_LIMIT_MS),
    });
    return response.status === 200;
  } catch {
    return false;
  }
}
