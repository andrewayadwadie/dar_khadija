import type { Locale } from "@dar-khadija/i18n";
import { Button } from "@dar-khadija/ui";
import { useTranslations } from "next-intl";
import { EmptyState } from "../EmptyState";

/** What her orders show while she has none. */
export function OrdersEmpty({ locale }: { locale: Locale }) {
  const t = useTranslations("storefront.account.orders");
  return (
    <EmptyState icon="bag" title={t("empty")} lead={t("emptyLead")}>
      <Button href={`/${locale}/new`}>{t("browse")}</Button>
    </EmptyState>
  );
}
