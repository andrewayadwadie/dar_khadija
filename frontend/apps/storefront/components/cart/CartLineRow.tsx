import type { Locale } from "@dar-khadija/i18n";
import { CartItem, useLocale } from "@dar-khadija/ui";
import { useTranslations } from "next-intl";
import type { CartLine } from "@/lib/shop/shopStore";
import { storedImageOptions } from "../StoredImage";

interface CartLineRowProps {
  line: CartLine;
  locale: Locale;
  quantity: number;
  busy: boolean;
  onQuantity: (quantity: number) => void;
  onRemove: () => void;
}

/** One line of the bag, with what changed since she last saw it. One that cannot be bought any more only offers to be removed. */
export function CartLineRow({
  line,
  locale,
  quantity,
  busy,
  onQuantity,
  onRemove,
}: CartLineRowProps) {
  const t = useTranslations("storefront.cart");
  const { money, num } = useLocale(locale);
  const notes = line.warnings.map((warning) => {
    switch (warning) {
      case "PRICE_CHANGED":
        return t("priceChanged", {
          from: money(line.previousUnitPrice ?? line.unitPrice),
          to: money(line.unitPrice),
        });
      case "QUANTITY_REDUCED":
        return t("quantityReduced", {
          from: num(line.previousQuantity ?? line.quantity),
          to: num(line.quantity),
        });
      case "OUT_OF_STOCK":
        return t("soldOut");
      case "UNAVAILABLE":
        return t("unavailable");
    }
  });
  const choice = [line.color, line.size].filter(Boolean).join(locale === "ar" ? "، " : ", ");
  return (
    <CartItem
      name={line.name}
      variant={choice || undefined}
      // The page of a product that is hidden now would only say that it was not found.
      href={line.available ? `/${locale}/p/${line.slug}` : undefined}
      image={line.image?.url}
      blurDataURL={line.image?.lqip}
      {...storedImageOptions}
      price={line.unitPrice}
      quantity={quantity}
      max={line.maxQuantity}
      onQuantity={onQuantity}
      onRemove={onRemove}
      busy={busy}
      unavailable={!line.available}
      note={notes}
      locale={locale}
    />
  );
}
