import { useApi } from "@dar-khadija/api-client";
import { Button, Skeleton, useLocale } from "@dar-khadija/ui";
import { useTranslations } from "next-intl";
import { Card } from "@/components/Card";
import { StockBadge, useVariantName } from "@/components/catalog/StockBits";
import { LoadError } from "@/components/PageGuard";
import { useProductName } from "../catalog/products/products";

/** The low-stock list is already ordered by quantity, sold out first. */
export function LowStock() {
  const t = useTranslations("dashboard");
  const { num, lang } = useLocale();
  const name = useProductName();
  const variant = useVariantName();
  const { data, isLoadingError, refetch } = useApi().useQuery(
    "get",
    "/api/v1/admin/stock/low",
    { params: { query: { page: 1, pageSize: 4 } } },
    { staleTime: 0 },
  );
  return (
    <Card
      title={t("overview.lowStock", { n: data ? num(data.total) : "—" })}
      action={
        <Button variant="link" href={`/${lang}/catalog/stock/low`}>
          {t("overview.allLowStock")}
        </Button>
      }
    >
      {isLoadingError ? (
        <LoadError onRetry={() => void refetch()} />
      ) : !data ? (
        <Skeleton className="h-60 rounded-md!" />
      ) : data.items.length === 0 ? (
        <p className="text-body text-ink-muted">{t("catalog.lowStock.empty")}</p>
      ) : (
        <ul className="divide-y divide-line">
          {data.items.map((item) => (
            <li
              key={item.variantId}
              className="flex items-center justify-between gap-3 py-2 first:pt-0 last:pb-0"
            >
              <div className="grid min-w-0">
                <bdi className="truncate font-semibold text-ink-heading">
                  {name({ nameAr: item.productNameAr, nameEn: item.productNameEn })}
                </bdi>
                <bdi className="truncate text-body-sm text-ink-muted">{variant(item)}</bdi>
              </div>
              <StockBadge quantity={item.stockQuantity} low />
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
