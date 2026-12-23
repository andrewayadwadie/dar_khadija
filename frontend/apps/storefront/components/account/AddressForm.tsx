"use client";

import { ApiError, type components, useApi } from "@dar-khadija/api-client";
import { formatNumber, type Locale } from "@dar-khadija/i18n";
import { Alert, Button, Checkbox, PhoneField, Select, TextField } from "@dar-khadija/ui";
import { useMutation } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { type Ref, useState } from "react";
import { Controller, useController, useForm } from "react-hook-form";
import { type Address, type Governorate, inLanguage } from "@/lib/auth/useAddresses";
import { isRefusal, useRefusalText } from "../login/useRefusalText";

type Input = components["schemas"]["AddressInput"];
type Typed = Record<keyof Input, string>;

/** She has at most this many; the server decides. */
export const MOST_ADDRESSES = 10;

/** In the order of the form, so the first one with an error is the first she sees. */
const fields = [
  "governorateId",
  "city",
  "area",
  "street",
  "building",
  "floor",
  "apartment",
  "landmark",
  "label",
  "extraPhone",
] as const satisfies (keyof Input)[];

/** The others are optional and can only hold something unreadable. */
const errorKeys = {
  governorateId: "governorateError",
  city: "cityError",
  street: "streetError",
  building: "buildingError",
  extraPhone: "extraPhoneError",
} as const satisfies Partial<Typed>;

const typedOf = (address?: Input): Typed => ({
  governorateId: address ? String(address.governorateId) : "",
  city: address?.city ?? "",
  area: address?.area ?? "",
  street: address?.street ?? "",
  building: address?.building ?? "",
  floor: address?.floor ?? "",
  apartment: address?.apartment ?? "",
  landmark: address?.landmark ?? "",
  label: address?.label ?? "",
  extraPhone: address?.extraPhone?.replace("+20", "") ?? "",
});

const inputOf = (typed: Typed): Input => {
  const optional = (text: string) => text.trim() || null;
  return {
    governorateId: Number(typed.governorateId),
    city: typed.city,
    area: optional(typed.area),
    street: typed.street,
    building: typed.building,
    floor: optional(typed.floor),
    apartment: optional(typed.apartment),
    landmark: optional(typed.landmark),
    label: optional(typed.label),
    extraPhone: optional(typed.extraPhone),
  };
};

/** The fields of the form that the server names. */
const refusedFields = (refusal: unknown) =>
  refusal instanceof ApiError && refusal.code === "VALIDATION_FAILED"
    ? fields.filter((name) => refusal.errors?.[name])
    : [];

/** What the checkout (011) adds: an address can also be for one order only, and then it is not saved. */
export interface AddressForOrder {
  /** What she typed for this order before, to change it. */
  draft?: Input;
  /** False when she has as many addresses as an account can hold. */
  canSave: boolean;
  onUse: (address: Input) => void;
  labels: { save: string; use: string };
  /** For the button that places the order: it sends this form first when it is still open. */
  form: Ref<HTMLFormElement>;
}

/** A new address, or a change of one that is saved. */
export function AddressForm({
  locale,
  address,
  order,
  governorates,
  onSaved,
  onCancel,
  onOutdated,
}: {
  locale: Locale;
  address?: Address;
  order?: AddressForOrder;
  /** The ones she can choose. Hers may be missing: the shop can stop delivering there. */
  governorates: Governorate[];
  /** Gets all her addresses as they are now. */
  onSaved: (addresses: Address[]) => void;
  /** Without it there is nothing to go back to. */
  onCancel?: () => void;
  /** A refusal showed that her addresses or the governorates have changed meanwhile. */
  onOutdated: () => void;
}) {
  const t = useTranslations("storefront.account.addresses");
  const cancel = useTranslations("storefront.account")("cancel");
  const refusalText = useRefusalText(locale);
  const start = address ?? order?.draft;
  const { control, register, handleSubmit, setError, setValue, formState } = useForm<Typed>({
    defaultValues: typedOf(start),
  });
  const { errors } = formState;
  const [isKept, setKept] = useState(!order?.draft);

  const isServed = (id: string) => governorates.some((one) => String(one.id) === id);
  // Registered before the other fields, so it is also the first to take the focus.
  const governorate = useController({
    name: "governorateId",
    control,
    rules: { validate: (id) => isServed(id) || t("form.governorateError") },
  }).field;

  const create = useApi().useMutation("post", "/api/v1/me/addresses");
  const update = useApi().useMutation("put", "/api/v1/me/addresses/{id}");
  const save = useMutation({
    mutationFn: (body: Input) =>
      address
        ? update.mutateAsync({ params: { path: { id: address.id }, ...inLanguage(locale) }, body })
        : create.mutateAsync({ params: inLanguage(locale), body }),
    onSuccess: (addresses) => onSaved(addresses),
    onError: explain,
  });
  const isAtField =
    isRefusal(save.error, "GOVERNORATE_NOT_SERVED") || refusedFields(save.error).length > 0;

  function submit(typed: Typed) {
    if (save.isPending) return;
    if (order && !(order.canSave && isKept)) order.onUse(inputOf(typed));
    else save.mutate(inputOf(typed));
  }

  function explain(refusal: Error) {
    if (isRefusal(refusal, "GOVERNORATE_NOT_SERVED", "ADDRESS_LIMIT", "ADDRESS_NOT_FOUND"))
      onOutdated();
    if (isRefusal(refusal, "GOVERNORATE_NOT_SERVED")) {
      setValue("governorateId", "");
      setError("governorateId", { message: t("form.notServed") }, { shouldFocus: true });
    }
    refusedFields(refusal).forEach((name, index) =>
      setError(name, { message: errorOf(name) }, { shouldFocus: index === 0 }),
    );
  }

  const errorOf = (name: keyof Typed) =>
    t(`form.${name in errorKeys ? errorKeys[name as keyof typeof errorKeys] : "fieldError"}`);
  const text = (name: Exclude<keyof Typed, "governorateId" | "extraPhone">, maxLength: number) => ({
    ...register(name),
    label: t(`form.${name}`),
    error: errors[name]?.message,
    maxLength,
  });
  const needed = (name: "city" | "street" | "building", maxLength: number) => ({
    ...text(name, maxLength),
    ...register(name, { validate: (typed) => typed.trim() !== "" || errorOf(name) }),
    required: true,
  });

  return (
    <>
      {save.error && !isAtField && (
        <Alert tone="danger">
          {isRefusal(save.error, "ADDRESS_LIMIT")
            ? t("limit", { count: formatNumber(MOST_ADDRESSES, locale) })
            : isRefusal(save.error, "ADDRESS_NOT_FOUND")
              ? t("gone")
              : refusalText(save.error)}
        </Alert>
      )}
      <form
        ref={order?.form}
        method="post" // Without JavaScript her address must not end up in the address bar.
        noValidate
        onSubmit={handleSubmit(submit)}
        className="grid gap-5"
      >
        <Select
          {...governorate}
          value={isServed(governorate.value) ? governorate.value : ""}
          label={t("form.governorate")}
          placeholder={t("form.governorateError")}
          options={governorates.map(({ id, name }) => ({ value: String(id), label: name }))}
          hint={
            start && !isServed(String(start.governorateId)) && !isServed(governorate.value)
              ? address
                ? t("form.notServedNamed", { governorate: address.governorate })
                : t("form.notServed")
              : undefined
          }
          error={errors.governorateId?.message}
          autoComplete="address-level1"
          required
        />
        <div className="grid gap-5 sm:grid-cols-2">
          <TextField {...needed("city", 100)} autoComplete="address-level2" />
          <TextField {...text("area", 100)} autoComplete="address-level3" />
        </div>
        <TextField {...needed("street", 100)} autoComplete="address-line1" />
        <TextField {...needed("building", 20)} />
        <div className="grid grid-cols-2 gap-5">
          <TextField {...text("floor", 20)} />
          <TextField {...text("apartment", 20)} />
        </div>
        <TextField {...text("landmark", 200)} />
        <TextField {...text("label", 30)} hint={t("form.labelHint")} />
        <Controller
          name="extraPhone"
          control={control}
          rules={{ validate: (phone) => /^(1[0125]\d{8})?$/.test(phone) || errorOf("extraPhone") }}
          render={({ field }) => (
            <PhoneField
              {...field}
              label={t("form.extraPhone")}
              hint={t("form.extraPhoneHint")}
              error={errors.extraPhone?.message}
              autoComplete="off"
            />
          )}
        />
        {order?.canSave && (
          <Checkbox
            label={order.labels.save}
            checked={isKept}
            onChange={({ target }) => setKept(target.checked)}
          />
        )}
        <div className="flex flex-wrap gap-3">
          <Button
            type="submit"
            size="lg"
            variant={order ? "secondary" : "primary"}
            loading={save.isPending}
          >
            {order ? order.labels.use : t("form.save")}
          </Button>
          {onCancel && (
            <Button variant="ghost" size="lg" onClick={onCancel}>
              {cancel}
            </Button>
          )}
        </div>
      </form>
    </>
  );
}
