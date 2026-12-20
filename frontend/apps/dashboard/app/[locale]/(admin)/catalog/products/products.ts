"use client";

import { type components, useApi } from "@dar-khadija/api-client";
import { useLocale } from "@dar-khadija/ui";
import { useTranslations } from "next-intl";

export type Product = components["schemas"]["ProductListItem"];
type CategoryNode = components["schemas"]["CategoryNode"];

/** The API takes at most this many products in one bulk change. */
export const MAX_BULK = 200;
/** The most that the API gives at once. */
export const MAX_PAGE = 100;

/** A product's name in the dashboard's language, else in the other one. */
export function useProductName() {
  const t = useTranslations("dashboard.catalog.products");
  const { lang } = useLocale();
  return ({ nameAr, nameEn }: Pick<Product, "nameAr" | "nameEn">) =>
    (lang === "ar" ? (nameAr ?? nameEn) : (nameEn ?? nameAr)) || t("untitled");
}

export interface CategoryChoice {
  id: number;
  /** A child category says which parent it is under. */
  label: string;
}

/** Every category, children right after their parent, for the filter and the move dialog. */
export function useCategoryChoices(): CategoryChoice[] | undefined {
  const { lang } = useLocale();
  const tree = useApi().useQuery("get", "/api/v1/admin/categories").data;
  if (!tree) return undefined;
  const name = (node: CategoryNode) => (lang === "ar" ? node.nameAr : node.nameEn);
  return tree.flatMap((parent) => [
    { id: parent.id, label: name(parent) },
    ...parent.children.map((child) => ({
      id: child.id,
      label: `${name(parent)} › ${name(child)}`,
    })),
  ]);
}
