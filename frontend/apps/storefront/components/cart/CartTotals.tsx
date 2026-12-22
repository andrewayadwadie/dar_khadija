import type { Locale } from "@dar-khadija/i18n";
import { OrderSummary } from "@dar-khadija/ui";
import { useTranslations } from "next-intl";
import type { ReactNode } from "react";

/** What the bag comes to. There is no grand total: the shipping fee is only known at checkout. */
export function CartTotals({
  subtotal,
  busy,
  locale,
  children,
}: {
  subtotal: number;
  busy: boolean;
  locale: Locale;
  children?: ReactNode;
}) {
  const t = useTranslations("storefront.cart");
  return (
    <OrderSummary
      title={t("summary")}
      lines={[{ label: t("subtotal"), value: subtotal }]}
      busy={busy}
      locale={locale}
    >
      {children}
    </OrderSummary>
  );
}
