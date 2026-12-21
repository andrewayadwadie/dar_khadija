import { ApiError, type components, createApi } from "@dar-khadija/api-client";
import type { Locale } from "@dar-khadija/i18n";
import { getTranslations } from "next-intl/server";
import { cache } from "react";
import type { PageKey, Tag } from "./tags";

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

export type ProductCardView = components["schemas"]["ProductCardView"];
export type ProductPage = components["schemas"]["PagedListOfProductCardView"];

/** As many as a grid of 2, 3 or 4 columns fills evenly. */
export const BEST_SELLERS_PAGE_SIZE = 24;

const lastGoodBestSellers = new Map<string, ProductPage>();

/**
 * One page of /best-sellers. Throws when it cannot be read and there is no earlier copy, so Next.js keeps
 * showing what it has.
 */
export const getBestSellers = cache(async (locale: Locale, page: number): Promise<ProductPage> => {
  const name = `${locale}/${page}`;
  try {
    const { data } = await api("best-sellers", "catalog", "settings").GET(
      "/api/v1/products/best-sellers",
      { params: { query: { lang: locale, page, pageSize: BEST_SELLERS_PAGE_SIZE } } },
    );
    if (!Array.isArray(data?.items)) throw new Error("The API sent no products.");
    // The API returns empty items for a page past the end. Keep fallbacks only
    // for pages the storefront can render, including an empty first page.
    if (page === 1 || data.items.length > 0) lastGoodBestSellers.set(name, data);
    return data;
  } catch (error) {
    const known = lastGoodBestSellers.get(name);
    if (known) return known;
    // CI builds without an API.
    if (process.env.NEXT_PHASE === "phase-production-build") {
      return { items: [], page: 1, pageSize: BEST_SELLERS_PAGE_SIZE, total: 0 };
    }
    throw error;
  }
});
