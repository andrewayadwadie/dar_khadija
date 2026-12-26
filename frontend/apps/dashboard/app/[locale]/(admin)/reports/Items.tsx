import { Badge, useLocale } from "@dar-khadija/ui";
import { useTranslations } from "next-intl";
import { useProductName } from "../catalog/products/products";

interface Figures {
  pieces: number;
  revenue: number;
}
interface Item extends Figures {
  id: number;
  nameAr: string | null;
  nameEn: string | null;
  isDeleted: boolean;
}

export function useItems() {
  const t = useTranslations("dashboard.reports");
  const { num, money } = useLocale();
  const name = useProductName();
  const values = ({ pieces, revenue }: Figures) => [num(pieces), money(revenue)];
  function row(item: Item, child = false) {
    return {
      key: item.id,
      cells: [
        <span key="name" className={child ? "ps-6" : "font-semibold text-ink-heading"}>
          <bdi className="wrap-anywhere">{name(item)}</bdi>{" "}
          {item.isDeleted && <Badge>{t("deleted")}</Badge>}
        </span>,
        ...values(item),
      ],
    };
  }
  return { row, values };
}
