"use client";

import type { components } from "@dar-khadija/api-client";
import type { Locale } from "@dar-khadija/i18n";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { variantAvailability } from "@/components/variant-picker/VariantPickerSheet";
import { fromAvailability, type VariantRow } from "@/lib/variants";

function normalizeAvailability({
  options,
  variants,
}: components["schemas"]["VariantAvailabilityView"]) {
  return {
    options,
    variants: variants.map(fromAvailability),
  };
}

export function useLiveAvailability(
  productId: number,
  locale: Locale,
  initialVariants: readonly VariantRow[],
) {
  const queryClient = useQueryClient();
  const options = variantAvailability(productId, locale);
  const { data, refetch } = useQuery({
    ...options,
    select: normalizeAvailability,
    staleTime: 60_000,
    refetchOnWindowFocus: true,
  });

  async function refreshAvailability() {
    // An earlier read may have started before the server refused the add.
    await queryClient.cancelQueries({ queryKey: options.queryKey, exact: true });
    const result = await refetch();
    return result.isSuccess ? result.data.variants : undefined;
  }

  return {
    variants: data?.variants ?? initialVariants,
    options: data?.options,
    refreshAvailability,
  };
}
