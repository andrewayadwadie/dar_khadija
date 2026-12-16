import { type components, createApi } from "@dar-khadija/api-client";
import type { Locale } from "@dar-khadija/i18n";
import type { Tag } from "./tags";

export type PublicSettings = components["schemas"]["PublicSettings"];

/** A lost call from the API costs at most this long. */
const REFRESH_SECONDS = 60;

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
