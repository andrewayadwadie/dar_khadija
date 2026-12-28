import type { components } from "@dar-khadija/api-client";
import type { useTranslations } from "next-intl";
import type { RichText } from "@/components/editor/rich-text";
import { z } from "@/lib/zod";

type Schemas = components["schemas"];
export type PageDetails = Schemas["PageDetails"];
type T = ReturnType<typeof useTranslations<"dashboard.store">>;

/** In the order of the API's list. */
export const pageKeys = ["about", "returns", "delivery", "privacy", "terms"] as const;
export type PageKey = (typeof pageKeys)[number];

export const isPageKey = (key: string): key is PageKey =>
  (pageKeys as readonly string[]).includes(key);

/** Its address in the store, after the language. */
export const storePath = (key: PageKey) => (key === "about" ? "/about" : `/policies/${key}`);

/** The limits of the API. Search engines cut longer titles and descriptions anyway. */
const MAX = { title: 150, body: 100_000 };
export const SEO_MAX = { title: 70, description: 200 };

export const contentLanguages = ["ar", "en"] as const;
export type ContentLanguage = (typeof contentLanguages)[number];
export type Suffix = "Ar" | "En";
export const suffixOf = { ar: "Ar", en: "En" } as const;
export const languageOf = (field: string): ContentLanguage => (field.endsWith("En") ? "en" : "ar");

type TextName = `${"title" | "seoTitle" | "seoDescription"}${Suffix}`;
type BodyName = `body${Suffix}`;

export type PageValues = Record<TextName, string> &
  Record<BodyName, RichText> & { heroImageUrl: string | null };

export function pageSchema(t: T, num: (value: number) => string) {
  const text = (max: number) =>
    z
      .string()
      .trim()
      .max(max, t("tooLong", { max: num(max) }));
  const body = z
    .object({ html: z.string(), json: z.string() })
    .refine(({ html }) => html.length <= MAX.body, t("pages.bodyTooLong"));

  return z.object({
    titleAr: text(MAX.title),
    titleEn: text(MAX.title),
    bodyAr: body,
    bodyEn: body,
    heroImageUrl: z.string().nullable(),
    seoTitleAr: text(SEO_MAX.title),
    seoTitleEn: text(SEO_MAX.title),
    seoDescriptionAr: text(SEO_MAX.description),
    seoDescriptionEn: text(SEO_MAX.description),
  });
}

export function toValues({ draft }: PageDetails): PageValues {
  return {
    titleAr: draft.titleAr ?? "",
    titleEn: draft.titleEn ?? "",
    bodyAr: { html: draft.bodyHtmlAr ?? "", json: draft.bodyJsonAr ?? "" },
    bodyEn: { html: draft.bodyHtmlEn ?? "", json: draft.bodyJsonEn ?? "" },
    heroImageUrl: draft.heroImageUrl,
    seoTitleAr: draft.seoTitleAr ?? "",
    seoTitleEn: draft.seoTitleEn ?? "",
    seoDescriptionAr: draft.seoDescriptionAr ?? "",
    seoDescriptionEn: draft.seoDescriptionEn ?? "",
  };
}

export function toRequest(
  values: PageValues,
  version: string,
): Schemas["PageDraft"] & { version: string } {
  return {
    titleAr: values.titleAr.trim() || null,
    titleEn: values.titleEn.trim() || null,
    bodyHtmlAr: values.bodyAr.html || null,
    bodyHtmlEn: values.bodyEn.html || null,
    bodyJsonAr: values.bodyAr.json || null,
    bodyJsonEn: values.bodyEn.json || null,
    heroImageUrl: values.heroImageUrl,
    seoTitleAr: values.seoTitleAr.trim() || null,
    seoTitleEn: values.seoTitleEn.trim() || null,
    seoDescriptionAr: values.seoDescriptionAr.trim() || null,
    seoDescriptionEn: values.seoDescriptionEn.trim() || null,
    version,
  };
}

/** The API has two fields for what is one text here. */
export const fieldOf = (field: string) => field.replace(/^body(Html|Json)/, "body");

/** The words alone, as one line. */
export const plainText = (html: string) =>
  html
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ")
    .trim();

/** Like the API: a text has at least one letter or digit. */
const hasText = (html: string) => /[\p{L}\p{N}]/u.test(plainText(html));

/** What publishing still needs, in the order of the form. */
export function missingIn(values: PageValues): (`title${Suffix}` | BodyName)[] {
  return (["Ar", "En"] as const).flatMap((suffix) => [
    ...(values[`title${suffix}`].trim() ? [] : [`title${suffix}` as const]),
    ...(hasText(values[`body${suffix}`].html) ? [] : [`body${suffix}` as const]),
  ]);
}

const CONTEXT = 30;
const EXCERPT = 160;

/** Two long texts, cut to the part where they begin to differ. */
export function excerpts(mine: string, latest: string): [string, string] {
  let start = 0;
  while (start < mine.length && mine[start] === latest[start]) start++;
  // From the beginning of a word.
  const from = start <= CONTEXT ? 0 : mine.lastIndexOf(" ", start - CONTEXT) + 1;
  const cut = (text: string) => {
    const part = text.slice(from, from + EXCERPT);
    if (!part) return "";
    return `${from > 0 ? "… " : ""}${part}${text.length > from + EXCERPT ? " …" : ""}`;
  };
  return [cut(mine), cut(latest)];
}
