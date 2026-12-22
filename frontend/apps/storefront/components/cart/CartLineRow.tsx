import type { Locale } from "@dar-khadija/i18n";
import { CartItem } from "@dar-khadija/ui";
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

/** One line of the bag. One that cannot be bought any more only offers to be removed. */
export function CartLineRow({
  line,
  locale,
  quantity,
  busy,
  onQuantity,
  onRemove,
}: CartLineRowProps) {
  const t = useTranslations("storefront.cart");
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
      note={line.available ? undefined : t("unavailable")}
      locale={locale}
    />
  );
}
