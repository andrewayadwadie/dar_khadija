"use client";

import { type components, useApi } from "@dar-khadija/api-client";
import { type PickerItem, SearchPicker, type SearchPickerProps, useLocale } from "@dar-khadija/ui";
import { keepPreviousData } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { useProductName } from "@/app/[locale]/(admin)/catalog/products/products";
import { ProductCover } from "@/components/catalog/ProductCover";

/** What a form keeps of a product: enough to name it again without asking. */
export type PickedProduct = components["schemas"]["ChosenProduct"];
type Row = PickerItem & { product: PickedProduct };

const RESULTS = 10;

export interface ProductPickerProps extends Pick<
  SearchPickerProps<Row>,
  "label" | "hint" | "error" | "max" | "disabled" | "ref"
> {
  value: PickedProduct[];
  onChange: (value: PickedProduct[]) => void;
}

/** Products found by name or code, also drafts: a coupon can be ready before its products are. */
export function ProductPicker({ value, onChange, ...rest }: ProductPickerProps) {
  const t = useTranslations("dashboard.pickers.product");
  const tList = useTranslations("dashboard.catalog.products");
  const { money } = useLocale();
  const nameOf = useProductName();
  const [q, setQ] = useState("");
  const found = useApi().useQuery(
    "get",
    "/api/v1/admin/products",
    { params: { query: { q, page: 1, pageSize: RESULTS } } },
    { enabled: q !== "", placeholderData: keepPreviousData },
  );

  const rowOf = (product: PickedProduct): Row => ({
    id: product.id,
    label: product.isDeleted ? t("deleted", { name: nameOf(product) }) : nameOf(product),
    product,
  });

  return (
    <SearchPicker<Row>
      {...rest}
      placeholder={t("placeholder")}
      chosen={value.map(rowOf)}
      onChange={(rows) => onChange(rows.map(({ product }) => product))}
      onSearch={setQ}
      results={found.data?.items.map(({ id, nameAr, nameEn, price, status, cover }) => ({
        ...rowOf({ id, nameAr, nameEn, isDeleted: false }),
        detail: [money(price), status !== "Active" && tList(`statuses.${status}`)]
          .filter(Boolean)
          .join(" · "),
        image: <ProductCover cover={cover} size="sm" />,
      }))}
      failed={found.isError}
      onRetry={() => void found.refetch()}
    />
  );
}
