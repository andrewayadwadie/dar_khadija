import type { components } from "@dar-khadija/api-client";
import type { useTranslations } from "next-intl";
import type { ContentLanguage } from "@/components/BilingualFields";
import type { ProductImage } from "@/components/catalog/ProductImageManager";
import { type MatrixRow, type MatrixValue } from "@/components/catalog/VariantMatrix";
import type { RichText } from "@/components/editor/rich-text";
import { mergeFields } from "@/lib/use-settings-form";
import { z } from "@/lib/zod";

type Schemas = components["schemas"];
export type ProductView = Schemas["ProductView"];
type T = ReturnType<typeof useTranslations<"dashboard.catalog.editor">>;

/** The limits of the API (Product, ProductImage and the product validator). */
export const MAX = {
  name: 150,
  shortDescription: 300,
  description: 20_000,
  care: 1000,
  modelInfo: 300,
  keywords: 500,
  seoTitle: 70,
  seoDescription: 200,
  weight: 50_000,
  price: 10_000_000,
  links: 50,
  sku: 64,
};

type Bilingual<Name extends string> = `${Name}${"Ar" | "En"}`;
type TextName = Bilingual<
  | "name"
  | "shortDescription"
  | "care"
  | "modelInfo"
  | "searchKeywords"
  | "seoTitle"
  | "seoDescription"
>;

export type ProductValues = Record<TextName, string> &
  Record<Bilingual<"description">, RichText> & {
    slug: string;
    /** Lookups and the category as the select gives them: "" is none. */
    categoryId: string;
    productTypeId: string;
    ageGroupId: string;
    materialId: string;
    fitId: string;
    seasonId: string;
    /** As typed. */
    price: string;
    compareAtPrice: string;
    costPrice: string;
    /** yyyy-mm-dd, or "". */
    newUntil: string;
    videoUrl: string;
    weightGrams: string;
    tagIds: number[];
    occasionIds: number[];
    /** Sent on its own after the other saves: the API keeps the best sellers' order apart. */
    isBestSeller: boolean;
    matrix: MatrixValue;
    images: ProductImage[];
  };

export const suffixOf = { ar: "Ar", en: "En" } as const;
export const languageOf = (field: string): ContentLanguage | null =>
  /En$/.test(field) ? "en" : /Ar$/.test(field) ? "ar" : null;

const text = (value: string | null) => value ?? "";
const id = (value: number | null) => (value === null || value === 0 ? "" : String(value));
const amount = (value: number | null) => (value === null ? "" : String(value));

/** The matrix as the form holds it: the chosen colours and sizes come from the rows. */
export function matrixOf(variants: ProductView["variants"]): MatrixValue {
  const unique = (ids: (number | null)[]) => [
    ...new Set(ids.filter((each): each is number => each !== null)),
  ];
  const rows: MatrixRow[] = variants.map((variant) => ({
    colorId: variant.colorId,
    sizeId: variant.sizeId,
    sku: variant.sku ?? "",
    stockQuantity: variant.stockQuantity,
    isActive: variant.isActive,
  }));
  return {
    colorIds: unique(variants.map((variant) => variant.colorId)),
    sizeIds: unique(variants.map((variant) => variant.sizeId)),
    rows:
      rows.length > 0
        ? rows
        : [{ colorId: null, sizeId: null, sku: "", stockQuantity: 0, isActive: true }],
  };
}

export const emptyProduct: ProductValues = toValues(null);

export function toValues(product: ProductView | null): ProductValues {
  const p = product;
  return {
    nameAr: text(p?.nameAr ?? null),
    nameEn: text(p?.nameEn ?? null),
    slug: p?.slug ?? "",
    shortDescriptionAr: text(p?.shortDescriptionAr ?? null),
    shortDescriptionEn: text(p?.shortDescriptionEn ?? null),
    descriptionAr: { html: text(p?.descriptionHtmlAr ?? null), json: "" },
    descriptionEn: { html: text(p?.descriptionHtmlEn ?? null), json: "" },
    categoryId: id(p?.categoryId ?? null),
    productTypeId: id(p?.productTypeId ?? null),
    ageGroupId: id(p?.ageGroupId ?? null),
    materialId: id(p?.materialId ?? null),
    fitId: id(p?.fitId ?? null),
    seasonId: id(p?.seasonId ?? null),
    price: p ? amount(p.price) : "",
    compareAtPrice: amount(p?.compareAtPrice ?? null),
    costPrice: amount(p?.costPrice ?? null),
    newUntil: text(p?.newUntil ?? null),
    careAr: text(p?.careAr ?? null),
    careEn: text(p?.careEn ?? null),
    modelInfoAr: text(p?.modelInfoAr ?? null),
    modelInfoEn: text(p?.modelInfoEn ?? null),
    videoUrl: text(p?.videoUrl ?? null),
    weightGrams: p?.weightGrams == null ? "" : String(p.weightGrams),
    searchKeywordsAr: text(p?.searchKeywordsAr ?? null),
    searchKeywordsEn: text(p?.searchKeywordsEn ?? null),
    seoTitleAr: text(p?.seoTitleAr ?? null),
    seoTitleEn: text(p?.seoTitleEn ?? null),
    seoDescriptionAr: text(p?.seoDescriptionAr ?? null),
    seoDescriptionEn: text(p?.seoDescriptionEn ?? null),
    tagIds: p?.tagIds ?? [],
    occasionIds: p?.occasionIds ?? [],
    isBestSeller: p?.isBestSeller ?? false,
    matrix: matrixOf(p?.variants ?? []),
    images: p?.images ?? [],
  };
}

const orNull = (value: string) => value.trim() || null;
const numberOrNull = (value: string) => (value.trim() === "" ? null : Number(value));

export function toBody(values: ProductValues, rowVersion: string | null): Schemas["ProductBody"] {
  return {
    nameAr: orNull(values.nameAr),
    nameEn: orNull(values.nameEn),
    slug: orNull(values.slug),
    shortDescriptionAr: orNull(values.shortDescriptionAr),
    shortDescriptionEn: orNull(values.shortDescriptionEn),
    descriptionHtmlAr: values.descriptionAr.html || null,
    descriptionHtmlEn: values.descriptionEn.html || null,
    categoryId: Number(values.categoryId),
    productTypeId: Number(values.productTypeId),
    ageGroupId: Number(values.ageGroupId),
    materialId: numberOrNull(values.materialId),
    fitId: numberOrNull(values.fitId),
    seasonId: numberOrNull(values.seasonId),
    price: Number(values.price || 0),
    compareAtPrice: numberOrNull(values.compareAtPrice),
    costPrice: numberOrNull(values.costPrice),
    newUntil: orNull(values.newUntil),
    careAr: orNull(values.careAr),
    careEn: orNull(values.careEn),
    modelInfoAr: orNull(values.modelInfoAr),
    modelInfoEn: orNull(values.modelInfoEn),
    videoUrl: orNull(values.videoUrl),
    weightGrams: numberOrNull(values.weightGrams),
    searchKeywordsAr: orNull(values.searchKeywordsAr),
    searchKeywordsEn: orNull(values.searchKeywordsEn),
    seoTitleAr: orNull(values.seoTitleAr),
    seoTitleEn: orNull(values.seoTitleEn),
    seoDescriptionAr: orNull(values.seoDescriptionAr),
    seoDescriptionEn: orNull(values.seoDescriptionEn),
    tagIds: values.tagIds,
    occasionIds: values.occasionIds,
    rowVersion,
  };
}

export function toVariants(matrix: MatrixValue, rowVersion: string): Schemas["SaveVariantsBody"] {
  return {
    rowVersion,
    colorIds: matrix.colorIds,
    sizeIds: matrix.sizeIds,
    rows: matrix.rows.map((row) => ({ ...row, sku: row.sku.trim() || null })),
  };
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** Which of the saves the changes need. The pictures' files are saved when they are added. */
export function changesIn(base: ProductValues, mine: ProductValues) {
  const { matrix, images, isBestSeller, ...fields } = mine;
  const {
    matrix: baseMatrix,
    images: baseImages,
    isBestSeller: wasBestSeller,
    ...baseFields
  } = base;
  const order = (list: ProductImage[]) => list.map((image) => image.id);
  const describedOf = (list: ProductImage[]) =>
    list.map(({ id, altAr, altEn, colorId }) => ({ id, altAr, altEn, colorId }));
  const described = images.filter((image) => {
    const before = baseImages.find((each) => each.id === image.id);
    return before && !same(describedOf([before]), describedOf([image]));
  });
  return {
    fields: !same(fields, baseFields),
    matrix: !same(matrix, baseMatrix),
    order: !same(order(images), order(baseImages)),
    described,
    bestSeller: isBestSeller !== wasBestSeller,
  };
}

/**
 * Her changes on top of what someone else saved: field by field for the form and the matrix. For the
 * pictures, those the other one added stay and those deleted go; her alt texts, colours and order win.
 */
export function mergeProduct(
  base: ProductValues,
  mine: ProductValues,
  latest: ProductValues,
): ProductValues {
  const merged = mergeFields(base, mine, latest);
  merged.images = mergeImages(base.images, mine.images, latest.images);
  return merged;
}

export function mergeImages(
  base: ProductImage[],
  mine: ProductImage[],
  latest: ProductImage[],
): ProductImage[] {
  // Field by field: hers where she changed it, otherwise the newest.
  const described = latest.map((image) => {
    const [before, hers] = [base, mine].map((list) => list.find((each) => each.id === image.id));
    if (!before || !hers) return image;
    const merged = { ...image };
    for (const key of ["altAr", "altEn", "colorId"] as const) {
      if (hers[key] !== before[key]) Object.assign(merged, { [key]: hers[key] });
    }
    return merged;
  });
  const movedByHer = !same(
    base.map((image) => image.id),
    mine.map((image) => image.id),
  );
  if (!movedByHer) return described;
  const place = (image: ProductImage) => {
    const at = mine.findIndex((each) => each.id === image.id);
    return at === -1 ? mine.length : at;
  };
  return [...described].sort((a, b) => place(a) - place(b));
}

const hasText = (html: string) => /[\p{L}\p{N}]/u.test(html.replace(/<[^>]*>/g, " "));

export type Missing =
  "nameAr" | "nameEn" | "descriptionAr" | "descriptionEn" | "price" | "image" | "variant";

/** What publishing still needs, by the rules of the API, in the order of the checklist. */
export function missingIn(values: ProductValues): Missing[] {
  const missing: Missing[] = [];
  if (!values.nameAr.trim()) missing.push("nameAr");
  if (!values.nameEn.trim()) missing.push("nameEn");
  if (!hasText(values.descriptionAr.html)) missing.push("descriptionAr");
  if (!hasText(values.descriptionEn.html)) missing.push("descriptionEn");
  if (!(Number(values.price) > 0)) missing.push("price");
  if (values.images.length === 0) missing.push("image");
  if (!values.matrix.rows.some((row) => row.isActive)) missing.push("variant");
  return missing;
}

/** The checklist of the side column: one line for each requirement. */
export const checklist = [
  { key: "ar", needs: ["nameAr", "descriptionAr"] },
  { key: "en", needs: ["nameEn", "descriptionEn"] },
  { key: "image", needs: ["image"] },
  { key: "price", needs: ["price"] },
  { key: "variant", needs: ["variant"] },
] as const satisfies readonly { key: string; needs: readonly Missing[] }[];

export function productSchema(t: T, num: (value: number) => string) {
  const long = (max: number) => t("tooLong", { max: num(max) });
  const limited = (max: number) => z.string().trim().max(max, long(max));
  const required = z.string().min(1, t("required"));
  const money = (optional: boolean) =>
    z
      .string()
      .trim()
      .refine((value) => optional || value !== "", t("required"))
      .refine((value) => value === "" || /^\d+(\.\d{1,2})?$/.test(value), t("amount"))
      .refine((value) => value === "" || Number(value) <= MAX.price, t("amount"));
  const description = z
    .object({ html: z.string(), json: z.string() })
    .refine(({ html }) => html.length <= MAX.description, long(MAX.description));

  return z
    .object({
      nameAr: limited(MAX.name),
      nameEn: limited(MAX.name),
      slug: z
        .string()
        .trim()
        .max(MAX.name, long(MAX.name))
        .refine((value) => value === "" || /^[a-z0-9]+(-[a-z0-9]+)*$/.test(value), t("slugFormat")),
      shortDescriptionAr: limited(MAX.shortDescription),
      shortDescriptionEn: limited(MAX.shortDescription),
      descriptionAr: description,
      descriptionEn: description,
      categoryId: required,
      productTypeId: required,
      ageGroupId: required,
      materialId: z.string(),
      fitId: z.string(),
      seasonId: z.string(),
      price: money(false),
      compareAtPrice: money(true),
      costPrice: money(true),
      newUntil: z.string(),
      careAr: limited(MAX.care),
      careEn: limited(MAX.care),
      modelInfoAr: limited(MAX.modelInfo),
      modelInfoEn: limited(MAX.modelInfo),
      videoUrl: z
        .string()
        .trim()
        .refine((value) => value === "" || /^https?:\/\/\S+\.\S+/i.test(value), t("videoUrl")),
      weightGrams: z
        .string()
        .trim()
        .refine(
          (value) =>
            value === "" ||
            (/^\d+$/.test(value) && Number(value) >= 1 && Number(value) <= MAX.weight),
          t("weightError", { max: num(MAX.weight) }),
        ),
      searchKeywordsAr: limited(MAX.keywords),
      searchKeywordsEn: limited(MAX.keywords),
      seoTitleAr: limited(MAX.seoTitle),
      seoTitleEn: limited(MAX.seoTitle),
      seoDescriptionAr: limited(MAX.seoDescription),
      seoDescriptionEn: limited(MAX.seoDescription),
      tagIds: z.array(z.number()).max(MAX.links),
      occasionIds: z.array(z.number()).max(MAX.links),
      isBestSeller: z.boolean(),
      matrix: z.custom<MatrixValue>(),
      images: z.custom<ProductImage[]>(),
    })
    .refine(
      ({ price, compareAtPrice }) =>
        compareAtPrice === "" || price === "" || Number(compareAtPrice) > Number(price),
      { path: ["compareAtPrice"], message: t("compareAtError") },
    );
}

/** The API names the description by its HTML; the form by the text. */
export const fieldOf = (field: string) =>
  field.replace(/^descriptionHtml/, "description").replace(/\[(\d+)\]/g, ".$1");
