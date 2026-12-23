"use client";

import { ApiError, type components, useApi } from "@dar-khadija/api-client";
import { formatNumber, type Locale } from "@dar-khadija/i18n";
import { Alert, Button, PhoneField, Select, TextField } from "@dar-khadija/ui";
import { useMutation } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { Controller, useController, useForm } from "react-hook-form";
import { type Address, type Governorate, inLanguage } from "@/lib/auth/useAddresses";
import { isRefusal, useRefusalText } from "../login/useRefusalText";
import { AccountCard } from "./AccountCard";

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

const typedOf = (address?: Address): Typed => ({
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

/** A new address, or a change of one that is saved. */
export function AddressForm({
  locale,
  address,
  governorates,
  onSaved,
  onCancel,
  onOutdated,
}: {
  locale: Locale;
  address?: Address;
  /** The ones she can choose. Hers may be missing: the shop can stop delivering there. */
  governorates: Governorate[];
  /** Gets all her addresses as they are now. */
  onSaved: (addresses: Address[]) => void;
  onCancel: () => void;
  /** A refusal showed that her addresses or the governorates have changed meanwhile. */
  onOutdated: () => void;
}) {
  const t = useTranslations("storefront.account.addresses");
  const cancel = useTranslations("storefront.account")("cancel");
  const refusalText = useRefusalText(locale);
  const { control, register, handleSubmit, setError, setValue, formState } = useForm<Typed>({
    defaultValues: typedOf(address),
  });
  const { errors } = formState;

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
    <AccountCard title={t(address ? "form.edit" : "form.new")} step="form" replacesPage>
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
        method="post" // Without JavaScript her address must not end up in the address bar.
        noValidate
        onSubmit={handleSubmit((typed) => save.mutate(inputOf(typed)))}
        className="grid gap-5"
      >
        <Select
          {...governorate}
          value={isServed(governorate.value) ? governorate.value : ""}
          label={t("form.governorate")}
          placeholder={t("form.governorateError")}
          options={governorates.map(({ id, name }) => ({ value: String(id), label: name }))}
          hint={
            address && !isServed(String(address.governorateId)) && !isServed(governorate.value)
              ? t("form.notServedNamed", { governorate: address.governorate })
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
        <div className="flex flex-wrap gap-3">
          <Button type="submit" size="lg" loading={save.isPending}>
            {t("form.save")}
          </Button>
          <Button variant="ghost" size="lg" onClick={onCancel}>
            {cancel}
          </Button>
        </div>
      </form>
    </AccountCard>
  );
}
