/* eslint-disable no-restricted-syntax -- the hex values are colours stored in the lookup list: data, not styling */
import type { components } from "@dar-khadija/api-client";
import { z } from "@/lib/zod";

export type LookupView = components["schemas"]["LookupView"];
export type LookupBody = components["schemas"]["LookupBody"];
export type SizeGroup = NonNullable<components["schemas"]["SizeGroup"]>;

/** The lists of /admin/lookups/{kind}, in the order of the tabs. Size guides have their own screen. */
export const KINDS = [
  "product-types",
  "age-groups",
  "colors",
  "sizes",
  "tags",
  "materials",
  "occasions",
  "seasons",
  "fits",
] as const;
export type Kind = (typeof KINDS)[number];

export const isKind = (value: string): value is Kind =>
  (KINDS as readonly string[]).includes(value);

export const SIZE_GROUPS: readonly SizeGroup[] = ["Clothing", "Shoes", "Bags", "OneSize"];

/** The same limits as the Domain: CatalogLookup, Size, Color and AgeGroup. */
export const LIMITS = { name: 80, slug: 200, code: 10, oldestAge: 99 } as const;

/** A few swatches to start from; any other is typed as hex. */
export const PRESETS = [
  "#1F1F1F",
  "#F4F1EA",
  "#D9C3A5",
  "#E8A9B8",
  "#5C1F33",
  "#23324F",
  "#5E6B4E",
  "#CCE4D2",
] as const;

const HEX = /^#[0-9A-Fa-f]{6}$/;

/** A whole swatch: # and six hexadecimal digits. */
export const isHex = (value: string) => HEX.test(value);

export interface LookupValues {
  nameAr: string;
  nameEn: string;
  slug: string;
  isActive: boolean;
  hex: string;
  /** Text in the form; "" is no limit. */
  minAge: string;
  maxAge: string;
  code: string;
  group: SizeGroup;
}

type Texts = (
  key:
    | "nameArRequired"
    | "nameEnRequired"
    | "codeRequired"
    | "tooLong"
    | "hexInvalid"
    | "ageInvalid"
    | "ageOrder",
  values?: { max: number },
) => string;

const age = /^\d{1,2}$/;

/** Only the kind's own fields are checked; the others are not sent. */
export function lookupSchema(kind: Kind, t: Texts) {
  const text = (max: number) => z.string().trim().max(max, t("tooLong", { max }));
  return z
    .object({
      nameAr: text(LIMITS.name),
      nameEn: text(LIMITS.name),
      slug: text(LIMITS.slug),
      isActive: z.boolean(),
      hex: z.string().trim(),
      minAge: z.string().trim(),
      maxAge: z.string().trim(),
      code: text(LIMITS.code),
      group: z.enum(SIZE_GROUPS as [SizeGroup, ...SizeGroup[]]),
    })
    .superRefine((values, context) => {
      const fail = (path: keyof LookupValues, message: string) =>
        context.addIssue({ code: "custom", path: [path], message });
      if (kind === "sizes") {
        if (!values.code) fail("code", t("codeRequired"));
        return;
      }
      if (!values.nameAr) fail("nameAr", t("nameArRequired"));
      if (!values.nameEn) fail("nameEn", t("nameEnRequired"));
      if (kind === "colors" && !HEX.test(values.hex)) fail("hex", t("hexInvalid"));
      if (kind === "age-groups") {
        for (const field of ["minAge", "maxAge"] as const) {
          if (values[field] && !age.test(values[field])) fail(field, t("ageInvalid"));
        }
        if (
          age.test(values.minAge) &&
          age.test(values.maxAge) &&
          Number(values.maxAge) < Number(values.minAge)
        ) {
          fail("maxAge", t("ageOrder"));
        }
      }
    }) satisfies z.ZodType<LookupValues>;
}

export const emptyValues = (group: SizeGroup = "Clothing"): LookupValues => ({
  nameAr: "",
  nameEn: "",
  slug: "",
  isActive: true,
  hex: PRESETS[0],
  minAge: "",
  maxAge: "",
  code: "",
  group,
});

export const toValues = (view: LookupView): LookupValues => ({
  nameAr: view.nameAr ?? "",
  nameEn: view.nameEn ?? "",
  slug: view.slug ?? "",
  isActive: view.isActive,
  hex: view.hex ?? PRESETS[0],
  minAge: view.minAge === null ? "" : String(view.minAge),
  maxAge: view.maxAge === null ? "" : String(view.maxAge),
  code: view.code ?? "",
  group: view.group ?? "Clothing",
});

/** The API refuses a field of another kind, so those are sent as null. */
export function toBody(kind: Kind, values: LookupValues): LookupBody {
  const text = (value: string) => value.trim() || null;
  const number = (value: string) => (value.trim() === "" ? null : Number(value));
  const sizes = kind === "sizes";
  return {
    nameAr: sizes ? null : text(values.nameAr),
    nameEn: sizes ? null : text(values.nameEn),
    slug: sizes ? null : text(values.slug),
    isActive: values.isActive,
    hex: kind === "colors" ? values.hex.trim().toUpperCase() : null,
    minAge: kind === "age-groups" ? number(values.minAge) : null,
    maxAge: kind === "age-groups" ? number(values.maxAge) : null,
    code: sizes ? text(values.code) : null,
    group: sizes ? values.group : null,
  };
}

/** The item's name in the dashboard's language; a size is its code. */
export const lookupName = (lang: string, item: LookupView) =>
  item.code ?? (lang === "ar" ? item.nameAr : item.nameEn) ?? "";

/** The other language's name, shown beside it. */
export const otherName = (lang: string, item: LookupView) =>
  (lang === "ar" ? item.nameEn : item.nameAr) ?? "";

export const matches = (item: LookupView, search: string) => {
  const text = search.trim().toLowerCase();
  return (
    !text ||
    [item.nameAr, item.nameEn, item.slug, item.code, item.hex].some((value) =>
      value?.toLowerCase().includes(text),
    )
  );
};
