import type { components } from "@dar-khadija/api-client";
import { useLocale } from "@dar-khadija/ui";
import { useTranslations } from "next-intl";

/** Paper is always Arabic, so what is printed comes without the English name. */
type Delivery = NonNullable<components["schemas"]["PrintableOrder"]["delivery"]> & {
  governorateNameEn?: string | null;
};

/** Where an order goes, in one line. Whoever delivers it has to tell the floor from the apartment. */
export function OrderAddress({ delivery }: { delivery: Delivery }) {
  const t = useTranslations("dashboard.orders");
  const { lang } = useLocale();
  const { building, floor, apartment } = delivery;
  const parts = [
    (lang === "en" && delivery.governorateNameEn) || delivery.governorateNameAr,
    delivery.city,
    delivery.area,
    delivery.street,
    building && t("addressParts.building", { value: building }),
    floor && t("addressParts.floor", { value: floor }),
    apartment && t("addressParts.apartment", { value: apartment }),
    delivery.landmark,
  ].filter(Boolean);

  return (
    <p>
      {parts.map((part, index) => (
        <span key={index}>
          {index > 0 && t("addressSeparator")}
          <bdi>{part}</bdi>
        </span>
      ))}
    </p>
  );
}
