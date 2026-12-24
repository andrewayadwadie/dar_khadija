"use client";

import { type components, useApi } from "@dar-khadija/api-client";
import { type PickerItem, SearchPicker, type SearchPickerProps } from "@dar-khadija/ui";
import { useQuery } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useId, useState } from "react";

/** What a form keeps of a customer. Her phone only shows in the results, to tell two with one name apart. */
export type PickedCustomer = components["schemas"]["ChosenCustomer"];

export interface CustomerPickerProps extends Pick<
  SearchPickerProps<PickerItem>,
  "label" | "hint" | "error" | "max" | "disabled" | "ref"
> {
  value: PickedCustomer[];
  onChange: (value: PickedCustomer[]) => void;
}

/** Customers found by name or by their whole phone number. */
export function CustomerPicker({ value, onChange, ...rest }: CustomerPickerProps) {
  const t = useTranslations("dashboard.pickers.customer");
  const instance = useId();
  const [search, setSearch] = useState({ q: "", revision: 0 });
  const options = useApi().queryOptions("post", "/api/v1/admin/customers/search", {
    body: { q: search.q },
  });
  const found = useQuery({
    // The generated key includes the body, which is a name or a phone.
    queryKey: ["dashboard-customers", instance, search.revision],
    queryFn: (context) => options.queryFn({ ...context, queryKey: options.queryKey }),
    enabled: search.q !== "",
    // Names and phones do not stay in memory longer than they are shown.
    gcTime: 0,
  });

  return (
    <SearchPicker<PickerItem>
      {...rest}
      placeholder={t("placeholder")}
      chosen={value.map(({ id, name }) => ({ id, label: name }))}
      onChange={(rows) => onChange(rows.map(({ id, label }) => ({ id, name: label })))}
      onSearch={(q) => setSearch(({ revision }) => ({ q, revision: revision + 1 }))}
      results={found.data?.map(({ id, name, phone }) => ({
        id,
        label: name,
        detail: <bdi dir="ltr">{phone}</bdi>,
      }))}
      failed={found.isError}
      onRetry={() => void found.refetch()}
    />
  );
}
