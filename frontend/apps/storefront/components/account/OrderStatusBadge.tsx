import { Badge, type BadgeProps } from "@dar-khadija/ui";
import { useTranslations } from "next-intl";
import type { OrderStatus } from "@/lib/orders/useOrders";

/** The same colours as in the dashboard (docs/03-design-system.md, Order statuses). */
const tones: Record<OrderStatus, BadgeProps["tone"]> = {
  Pending: "warning",
  Confirmed: "brand",
  Preparing: "brand",
  Shipped: "brand",
  Delivered: "success",
  Cancelled: "neutral",
  Returned: "danger",
};

export function OrderStatusBadge({ status }: { status: OrderStatus }) {
  const t = useTranslations("storefront.account.orders.statuses");
  return <Badge tone={tones[status]}>{t(status)}</Badge>;
}
