import type { components } from "@dar-khadija/api-client";
import type { useTranslations } from "next-intl";
import { z } from "@/lib/zod";
import { SEO_MAX } from "../pages/pages";

type Schemas = components["schemas"];
export type AdminSettings = Schemas["AdminSettings"];
type T = ReturnType<typeof useTranslations<"dashboard.store">>;

export interface SeoValues {
  titleAr: string;
  titleEn: string;
  descriptionAr: string;
  descriptionEn: string;
  defaultImageUrl: string | null;
}

export const textFields = [
  { name: "titleAr", lang: "ar", max: SEO_MAX.title },
  { name: "titleEn", lang: "en", max: SEO_MAX.title },
  { name: "descriptionAr", lang: "ar", max: SEO_MAX.description },
  { name: "descriptionEn", lang: "en", max: SEO_MAX.description },
] as const;

export function seoSchema(t: T, num: (value: number) => string) {
  const text = (max: number) =>
    z
      .string()
      .trim()
      .max(max, t("tooLong", { max: num(max) }));

  return z
    .object({
      titleAr: text(SEO_MAX.title),
      titleEn: text(SEO_MAX.title),
      descriptionAr: text(SEO_MAX.description),
      descriptionEn: text(SEO_MAX.description),
      defaultImageUrl: z.string().nullable(),
    })
    .superRefine((values, context) => {
      // Like the API: both languages or neither.
      for (const field of ["title", "description"] as const) {
        const [ar, en] = [`${field}Ar`, `${field}En`] as const;
        if (!values[ar] === !values[en]) continue;
        context.addIssue({
          code: "custom",
          path: [values[ar] ? en : ar],
          message: t("seo.bothLanguages"),
        });
      }
    });
}

export const toValues = ({ seo }: AdminSettings): SeoValues => ({
  titleAr: seo.titleAr ?? "",
  titleEn: seo.titleEn ?? "",
  descriptionAr: seo.descriptionAr ?? "",
  descriptionEn: seo.descriptionEn ?? "",
  defaultImageUrl: seo.defaultImageUrl,
});

export const toRequest = (values: SeoValues, version: number): Schemas["UpdateSeo"] => ({
  titleAr: values.titleAr.trim() || null,
  titleEn: values.titleEn.trim() || null,
  descriptionAr: values.descriptionAr.trim() || null,
  descriptionEn: values.descriptionEn.trim() || null,
  defaultImageUrl: values.defaultImageUrl,
  version,
});
