import type { components } from "@dar-khadija/api-client";
import { z } from "@/lib/zod";

export type CategoryNode = components["schemas"]["CategoryNode"];
export type CategoryView = components["schemas"]["CategoryView"];
export type CategoryBody = components["schemas"]["CategoryBody"];

/** The same limits as Category in the Domain. */
export const LIMITS = {
  name: 80,
  description: 1000,
  seoTitle: 70,
  seoDescription: 200,
  homeMin: 4,
  homeMax: 24,
  homeDefault: 8,
} as const;

export interface CategoryValues {
  nameAr: string;
  nameEn: string;
  slug: string;
  /** "" is a main category. */
  parentId: string;
  descriptionAr: string;
  descriptionEn: string;
  imageUrl: string | null;
  bannerImageUrl: string | null;
  showOnHome: boolean;
  homeProductsCount: number;
  isActive: boolean;
  seoTitleAr: string;
  seoTitleEn: string;
  seoDescriptionAr: string;
  seoDescriptionEn: string;
}

type Texts = (
  key: "nameArRequired" | "nameEnRequired" | "tooLong",
  values?: { max: number },
) => string;

export function categorySchema(t: Texts) {
  const optional = (max: number) => z.string().trim().max(max, t("tooLong", { max }));
  const name = (required: "nameArRequired" | "nameEnRequired") =>
    z
      .string()
      .trim()
      .min(1, t(required))
      .max(LIMITS.name, t("tooLong", { max: LIMITS.name }));
  return z.object({
    nameAr: name("nameArRequired"),
    nameEn: name("nameEnRequired"),
    slug: optional(LIMITS.name),
    parentId: z.string(),
    descriptionAr: optional(LIMITS.description),
    descriptionEn: optional(LIMITS.description),
    imageUrl: z.string().nullable(),
    bannerImageUrl: z.string().nullable(),
    showOnHome: z.boolean(),
    homeProductsCount: z.number().int().min(LIMITS.homeMin).max(LIMITS.homeMax),
    isActive: z.boolean(),
    seoTitleAr: optional(LIMITS.seoTitle),
    seoTitleEn: optional(LIMITS.seoTitle),
    seoDescriptionAr: optional(LIMITS.seoDescription),
    seoDescriptionEn: optional(LIMITS.seoDescription),
  }) satisfies z.ZodType<CategoryValues>;
}

/** A new category: active, not on the home page, under the parent it was added from. */
export const emptyValues = (parentId?: number): CategoryValues => ({
  nameAr: "",
  nameEn: "",
  slug: "",
  parentId: parentId === undefined ? "" : String(parentId),
  descriptionAr: "",
  descriptionEn: "",
  imageUrl: null,
  bannerImageUrl: null,
  showOnHome: false,
  homeProductsCount: LIMITS.homeDefault,
  isActive: true,
  seoTitleAr: "",
  seoTitleEn: "",
  seoDescriptionAr: "",
  seoDescriptionEn: "",
});

export const toValues = (view: CategoryView): CategoryValues => ({
  nameAr: view.nameAr,
  nameEn: view.nameEn,
  slug: view.slug,
  parentId: view.parentId === null ? "" : String(view.parentId),
  descriptionAr: view.descriptionAr ?? "",
  descriptionEn: view.descriptionEn ?? "",
  imageUrl: view.imageUrl,
  bannerImageUrl: view.bannerImageUrl,
  showOnHome: view.showOnHome,
  homeProductsCount: view.homeProductsCount,
  isActive: view.isActive,
  seoTitleAr: view.seoTitleAr ?? "",
  seoTitleEn: view.seoTitleEn ?? "",
  seoDescriptionAr: view.seoDescriptionAr ?? "",
  seoDescriptionEn: view.seoDescriptionEn ?? "",
});

/** Empty text is sent as null, so that the API keeps nothing and makes the slug itself. */
export function toBody(values: CategoryValues): CategoryBody {
  const text = (value: string) => value.trim() || null;
  return {
    nameAr: text(values.nameAr),
    nameEn: text(values.nameEn),
    slug: text(values.slug),
    parentId: values.parentId === "" ? null : Number(values.parentId),
    descriptionAr: text(values.descriptionAr),
    descriptionEn: text(values.descriptionEn),
    imageUrl: values.imageUrl,
    bannerImageUrl: values.bannerImageUrl,
    showOnHome: values.showOnHome,
    homeProductsCount: values.homeProductsCount,
    isActive: values.isActive,
    seoTitleAr: text(values.seoTitleAr),
    seoTitleEn: text(values.seoTitleEn),
    seoDescriptionAr: text(values.seoDescriptionAr),
    seoDescriptionEn: text(values.seoDescriptionEn),
  };
}

/** The whole tree as the order endpoint takes it: each level counted from 1. */
export const toOrder = (tree: CategoryNode[]): components["schemas"]["CategoryOrderItem"][] =>
  tree.flatMap((parent, index) => [
    { id: parent.id, parentId: null, displayOrder: index + 1 },
    ...parent.children.map((child, childIndex) => ({
      id: child.id,
      parentId: parent.id,
      displayOrder: childIndex + 1,
    })),
  ]);

/** A category's name in the dashboard's language. */
export const nameIn = (lang: string, node: Pick<CategoryNode, "nameAr" | "nameEn">) =>
  lang === "ar" ? node.nameAr : node.nameEn;
