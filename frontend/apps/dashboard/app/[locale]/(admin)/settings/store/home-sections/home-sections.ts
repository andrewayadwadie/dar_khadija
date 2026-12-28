import type { components } from "@dar-khadija/api-client";
import type { useTranslations } from "next-intl";
import { isSiteLink } from "@/lib/site-link";
import { mergeRows } from "@/lib/use-settings-form";
import { z } from "@/lib/zod";

type Schemas = components["schemas"];
export type HomeSectionsSettings = Schemas["HomeSectionsSettings"];
export type HomeSectionType = Schemas["HomeSectionType"];
type T = ReturnType<typeof useTranslations<"dashboard.store">>;

/** The limits of the API. */
export const LIMITS = {
  title: 100,
  subtitle: 200,
  buttonText: 40,
  products: { min: 4, max: 24 },
  reviews: { min: 3, max: 12 },
} as const;

export const sectionTypes = [
  "Hero",
  "CategoryTiles",
  "BestSellers",
  "CategoryRows",
  "NewIn",
  "CustomerReviews",
  "PromoBand",
  "Newsletter",
] as const satisfies readonly HomeSectionType[];

/** Which settings a type has; the API refuses the fields of the others. */
export type Kind = "banner" | "list" | "none";

export const kindOf = (type: HomeSectionType): Kind =>
  type === "Hero" || type === "PromoBand"
    ? "banner"
    : type === "Newsletter" || type === "CategoryTiles"
      ? "none"
      : "list";

export const countRange = (type: HomeSectionType) =>
  type === "CustomerReviews" ? LIMITS.reviews : LIMITS.products;

export interface SectionRow {
  id: number;
  type: HomeSectionType;
  /** Sent back unchanged: an old one makes the API refuse the whole save. */
  version: string;
  isVisible: boolean;
  titleAr: string;
  titleEn: string;
  subtitleAr: string;
  subtitleEn: string;
  imageUrl: string | null;
  buttonTextAr: string;
  buttonTextEn: string;
  buttonLink: string;
  /** As typed. */
  itemCount: string;
}

export interface HomeSectionsValues {
  sections: SectionRow[];
}

export const textFields = [
  { name: "titleAr", lang: "ar", max: LIMITS.title },
  { name: "titleEn", lang: "en", max: LIMITS.title },
  { name: "subtitleAr", lang: "ar", max: LIMITS.subtitle },
  { name: "subtitleEn", lang: "en", max: LIMITS.subtitle },
] as const;

export const buttonFields = [
  { name: "buttonTextAr", lang: "ar", max: LIMITS.buttonText },
  { name: "buttonTextEn", lang: "en", max: LIMITS.buttonText },
] as const;

/** Arabic-Indic digits typed on an Arabic keyboard count as numbers. */
const latin = (typed: string) =>
  typed.trim().replace(/[٠-٩]/g, (digit) => String(digit.charCodeAt(0) - 0x0660));

export function homeSectionsSchema(t: T, num: (value: number) => string) {
  const text = (max: number) =>
    z
      .string()
      .trim()
      .max(max, t("tooLong", { max: num(max) }));

  const row = z
    .object({
      id: z.number(),
      type: z.enum(sectionTypes),
      version: z.string(),
      isVisible: z.boolean(),
      titleAr: text(LIMITS.title),
      titleEn: text(LIMITS.title),
      subtitleAr: text(LIMITS.subtitle),
      subtitleEn: text(LIMITS.subtitle),
      imageUrl: z.string().nullable(),
      buttonTextAr: text(LIMITS.buttonText),
      buttonTextEn: text(LIMITS.buttonText),
      buttonLink: z.string().trim(),
      itemCount: z.string(),
    })
    .superRefine((values, context) => {
      const say = (path: keyof SectionRow, message: string) =>
        context.addIssue({ code: "custom", path: [path], message });

      // Like the API: both languages or neither.
      for (const field of ["title", "subtitle"] as const) {
        const [ar, en] = [`${field}Ar`, `${field}En`] as const;
        if (!values[ar] !== !values[en]) say(values[ar] ? en : ar, t("homeSections.bothLanguages"));
      }

      const { type } = values;
      if (kindOf(type) === "banner") {
        const parts = ["buttonTextAr", "buttonTextEn", "buttonLink"] as const;
        const filled = parts.filter((name) => values[name]);
        if (filled.length > 0 && filled.length < parts.length) {
          for (const name of parts.filter((part) => !values[part]))
            say(name, t("homeSections.buttonTogether"));
        }
        if (values.buttonLink && !isSiteLink(values.buttonLink))
          say("buttonLink", t("announcement.linkInvalid"));
      }
      if (kindOf(type) === "list") {
        const { min, max } = countRange(type);
        const count = Number(latin(values.itemCount));
        if (!/^\d+$/.test(latin(values.itemCount)) || count < min || count > max)
          say("itemCount", t("homeSections.countInvalid", { min: num(min), max: num(max) }));
      }
    });

  return z.object({ sections: z.array(row) });
}

export const toValues = ({ sections }: HomeSectionsSettings): HomeSectionsValues => ({
  sections: sections.map((section) => ({
    id: section.id,
    type: section.type,
    version: section.version,
    isVisible: section.isVisible,
    titleAr: section.titleAr ?? "",
    titleEn: section.titleEn ?? "",
    subtitleAr: section.subtitleAr ?? "",
    subtitleEn: section.subtitleEn ?? "",
    imageUrl: section.imageUrl,
    buttonTextAr: section.buttonTextAr ?? "",
    buttonTextEn: section.buttonTextEn ?? "",
    buttonLink: section.buttonLink ?? "",
    itemCount: section.itemCount === null ? "" : String(section.itemCount),
  })),
});

/** Every section, in order. The fields of another kind are sent empty, as the API wants. */
export const toRequest = ({ sections }: HomeSectionsValues): Schemas["UpdateHomeSections"] => ({
  sections: sections.map((section) => {
    const kind = kindOf(section.type);
    const banner = kind === "banner";
    const or = (value: string) => value.trim() || null;
    return {
      id: section.id,
      isVisible: section.isVisible,
      version: section.version,
      titleAr: or(section.titleAr),
      titleEn: or(section.titleEn),
      subtitleAr: or(section.subtitleAr),
      subtitleEn: or(section.subtitleEn),
      imageUrl: banner ? section.imageUrl : null,
      buttonTextAr: banner ? or(section.buttonTextAr) : null,
      buttonTextEn: banner ? or(section.buttonTextEn) : null,
      buttonLink: banner ? or(section.buttonLink) : null,
      itemCount: kind === "list" ? Number(latin(section.itemCount)) : null,
    };
  }),
});

/**
 * The list with its versions is a version of its own: SQL Server's row versions only grow, and their
 * texts have one length, so the largest tells which copy is newer.
 */
export const versionOf = ({ sections }: HomeSectionsSettings): string =>
  sections.reduce((largest, { version }) => (version > largest ? version : largest), "");

/** Her changes on top of the newest copy. Sections are never added or removed. */
export const merge = (
  base: HomeSectionsValues,
  mine: HomeSectionsValues,
  latest: HomeSectionsValues,
): HomeSectionsValues => ({
  sections: mergeRows(base.sections, mine.sections, latest.sections, () => 0),
});
