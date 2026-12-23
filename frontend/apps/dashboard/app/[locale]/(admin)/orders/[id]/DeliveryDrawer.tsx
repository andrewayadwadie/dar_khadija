"use client";

import { useApi } from "@dar-khadija/api-client";
import {
  Alert,
  Button,
  Drawer,
  PhoneField,
  Price,
  Select,
  TextField,
  useLocale,
} from "@dar-khadija/ui";
import { useTranslations } from "next-intl";
import { useState } from "react";
import type { OpenDialog } from "@/lib/use-dialog-state";
import { errorCode } from "@/lib/use-error-text";
import { type Address, type Order, orderRequest, type WriteResult } from "./order";
import { staleOrder, WriteError } from "./WriteError";

type StreetField = "city" | "area" | "street" | "building" | "floor" | "apartment" | "landmark";
const fields: { key: StreetField; max: number; required?: boolean }[] = [
  { key: "city", max: 100, required: true },
  { key: "area", max: 100 },
  { key: "street", max: 100, required: true },
  { key: "building", max: 20, required: true },
  { key: "floor", max: 20 },
  { key: "apartment", max: 20 },
  { key: "landmark", max: 200 },
];

const localPhone = (phone?: string | null) => phone?.replace(/^\+20/, "") ?? "";

export function DeliveryDrawer({
  order,
  dialog,
  saved,
  reload,
}: { order: Order; dialog: OpenDialog } & WriteResult) {
  const t = useTranslations("dashboard.orders");
  const api = useApi();
  const { lang } = useLocale();
  const { delivery } = order;
  const [recipientName, setRecipientName] = useState(delivery.recipientName ?? "");
  const [recipientPhone, setRecipientPhone] = useState(localPhone(delivery.recipientPhone));
  const [address, setAddress] = useState<Address>({
    governorateId: delivery.governorateId,
    city: delivery.city ?? "",
    area: delivery.area,
    street: delivery.street ?? "",
    building: delivery.building ?? "",
    floor: delivery.floor,
    apartment: delivery.apartment,
    landmark: delivery.landmark,
    extraPhone: localPhone(delivery.extraPhone),
  });
  const governorates = api.useQuery("get", "/api/v1/governorates", { params: { query: { lang } } });
  const quote = api.useQuery(
    "get",
    "/api/v1/admin/orders/{id}/delivery-quote",
    {
      params: { path: { id: order.id }, query: { governorateId: address.governorateId } },
    },
    { enabled: dialog.open, staleTime: 0 },
  );
  const correction = api.useMutation("put", "/api/v1/admin/orders/{id}/delivery");
  const available = governorates.data ?? [];
  const name = lang === "ar" ? delivery.governorateNameAr : delivery.governorateNameEn;
  const options = available.map(({ id, name }) => ({ value: String(id), label: name }));
  if (!available.some(({ id }) => id === delivery.governorateId)) {
    options.unshift({ value: String(delivery.governorateId), label: name });
  }

  const valid =
    address.governorateId > 0 &&
    recipientName.trim().length >= 2 &&
    /^1[0125]\d{8}$/.test(recipientPhone) &&
    (!address.extraPhone || /^1[0125]\d{8}$/.test(address.extraPhone)) &&
    fields.every(({ key, required }) => !required || address[key]?.trim());

  return (
    <Drawer
      open={dialog.open}
      onClose={correction.isPending ? () => {} : dialog.close}
      label={t("correctDelivery")}
    >
      <form
        className="grid gap-5 p-5"
        onSubmit={(event) => {
          event.preventDefault();
          if (
            !valid ||
            !quote.data ||
            quote.isFetching ||
            quote.isError ||
            correction.isPending ||
            staleOrder(correction.error)
          )
            return;
          correction.mutate(
            {
              ...orderRequest(order.id),
              body: {
                recipientName: recipientName.trim(),
                recipientPhone: `+20${recipientPhone}`,
                address: {
                  ...address,
                  extraPhone: address.extraPhone ? `+20${address.extraPhone}` : null,
                },
                seenTotal: quote.data.total,
                version: order.version,
              },
            },
            {
              onSuccess: saved,
              onError: (error) => {
                if (errorCode(error) === "PRICE_CHANGED") void quote.refetch();
              },
            },
          );
        }}
      >
        <h2 className="font-display text-heading-3 text-ink-heading">{t("correctDelivery")}</h2>
        <TextField
          label={t("recipient")}
          maxLength={100}
          minLength={2}
          required
          value={recipientName}
          onChange={({ currentTarget: { value } }) => setRecipientName(value)}
        />
        <PhoneField
          label={t("recipientPhone")}
          required
          value={recipientPhone}
          onChange={setRecipientPhone}
        />
        <Select
          label={t("governorate")}
          value={String(address.governorateId)}
          options={options}
          onChange={({ currentTarget: { value } }) => {
            correction.reset();
            setAddress({ ...address, governorateId: Number(value) });
          }}
        />
        <div className="grid gap-3 sm:grid-cols-2">
          {fields.map(({ key, max, required }) => (
            <TextField
              key={key}
              label={t(`address.${key}`)}
              value={address[key] ?? ""}
              maxLength={max}
              required={required}
              onChange={({ currentTarget: { value } }) => setAddress({ ...address, [key]: value })}
            />
          ))}
          <PhoneField
            label={t("extraPhone")}
            value={address.extraPhone ?? ""}
            onChange={(extraPhone) => setAddress({ ...address, extraPhone })}
          />
        </div>
        <div className="min-h-24" aria-live="polite">
          {quote.isError ? (
            <WriteError error={quote.error} reload={reload} />
          ) : (
            quote.data && (
              <Alert tone="info" title={t("deliveryQuote")}>
                <dl className="grid gap-1">
                  <div className="flex justify-between gap-4">
                    <dt>{t("shipping")}</dt>
                    <dd>
                      <Price amount={quote.data.shippingFee} size="sm" />
                    </dd>
                  </div>
                  <div className="flex justify-between gap-4">
                    <dt>{t("total")}</dt>
                    <dd>
                      <Price amount={quote.data.total} size="sm" />
                    </dd>
                  </div>
                </dl>
              </Alert>
            )
          )}
        </div>
        <WriteError error={correction.error} reload={reload} />
        <div className="flex flex-wrap gap-2">
          <Button
            type="submit"
            disabled={!valid || !quote.data || quote.isError || staleOrder(correction.error)}
            loading={correction.isPending || quote.isFetching}
          >
            {t("saveCorrection")}
          </Button>
          <Button variant="outline" onClick={dialog.close} disabled={correction.isPending}>
            {t("close")}
          </Button>
        </div>
      </form>
    </Drawer>
  );
}
