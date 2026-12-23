"use client";

import { TextField, useLocale } from "@dar-khadija/ui";
import { useTranslations } from "next-intl";
import { useFormContext } from "react-hook-form";
import { Card } from "@/components/Card";
import { useReadOnly } from "../read-only";
import { LIMITS, type ShippingValues } from "./shipping";

/** What a customer can order on the site before the shop has to call her. */
export function OrderLimitsCard() {
  const t = useTranslations("dashboard.store.shipping");
  const { num } = useLocale();
  const readOnly = useReadOnly();
  const {
    register,
    formState: { errors },
  } = useFormContext<ShippingValues>();

  return (
    <Card title={t("orderLimits")}>
      <div className="grid items-start gap-x-6 gap-y-5 md:grid-cols-2">
        <TextField
          {...register("maxOrderTotal")}
          readOnly={readOnly}
          inputMode="decimal"
          label={t("maxOrderTotal")}
          hint={t("maxOrderTotalHint")}
          error={errors.maxOrderTotal?.message}
        />
        <TextField
          {...register("maxOpenOrders")}
          readOnly={readOnly}
          inputMode="numeric"
          label={t("maxOpenOrders")}
          hint={t("maxOpenOrdersHint", {
            min: num(LIMITS.openOrders.min),
            max: num(LIMITS.openOrders.max),
          })}
          error={errors.maxOpenOrders?.message}
        />
      </div>
    </Card>
  );
}
