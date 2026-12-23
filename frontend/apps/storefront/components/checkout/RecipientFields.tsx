"use client";

import { Checkbox, PhoneField, TextField } from "@dar-khadija/ui";
import { useTranslations } from "next-intl";
import { Controller, useFormContext, useWatch } from "react-hook-form";

/** What she tells about this order besides where it goes. */
export interface OrderDetails {
  isForOther: boolean;
  recipientName: string;
  recipientPhone: string;
  note: string;
}

/** Someone else can receive the parcel, on this order only (FR-002a). It needs a FormProvider. */
export function RecipientFields() {
  const t = useTranslations("storefront.checkout.recipient");
  const { control, formState, register } = useFormContext<OrderDetails>();
  const { errors } = formState;
  const isForOther = useWatch({ control, name: "isForOther" });

  return (
    <div className="grid grid-cols-1 gap-5 border-t border-line pt-5">
      <Checkbox {...register("isForOther")} label={t("other")} />
      {isForOther && (
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
          <TextField
            {...register("recipientName", {
              validate: (name) =>
                (name.trim().length >= 2 && name.trim().length <= 100) || t("nameError"),
            })}
            label={t("name")}
            error={errors.recipientName?.message}
            maxLength={100}
            autoComplete="off" // Not her own name, which the browser would offer.
            required
          />
          <Controller
            name="recipientPhone"
            control={control}
            rules={{ validate: (phone) => /^1[0125]\d{8}$/.test(phone) || t("phoneError") }}
            render={({ field }) => (
              <PhoneField
                {...field}
                label={t("phone")}
                hint={t("phoneHint")}
                error={errors.recipientPhone?.message}
                autoComplete="off"
                required
              />
            )}
          />
        </div>
      )}
    </div>
  );
}
