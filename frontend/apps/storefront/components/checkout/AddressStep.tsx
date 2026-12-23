"use client";

import type { components } from "@dar-khadija/api-client";
import type { Locale } from "@dar-khadija/i18n";
import { Alert, Badge, Button, ChoiceCard, Skeleton, useLocale } from "@dar-khadija/ui";
import { useTranslations } from "next-intl";
import type { ReactNode, Ref } from "react";
import { type Address, type Governorate, nameOf } from "@/lib/auth/useAddresses";
import type { Quote } from "@/lib/checkout/seenQuote";
import { AddressForm, MOST_ADDRESSES } from "../account/AddressForm";
import { AddressLines } from "../account/AddressLines";

export type AddressInput = components["schemas"]["AddressInput"];

/** One of her addresses by its id, or the one she types for this order. */
export type Chosen = number | "other";

export interface AddressStepProps {
  locale: Locale;
  addresses: Address[];
  /** The ones the shop delivers to right now. */
  governorates: Governorate[];
  chosen?: Chosen;
  onChoose: (chosen: Chosen) => void;
  /** The address for this order only, once she has typed it. */
  draft?: AddressInput;
  isFormOpen: boolean;
  onEdit: () => void;
  onUse: (address: AddressInput) => void;
  onSaved: (addresses: Address[]) => void;
  onOutdated: () => void;
  form: Ref<HTMLFormElement>;
  /** To the chosen address. Undefined while it is worked out. */
  shipping?: Quote["shipping"];
}

/** Where the order goes: one of her addresses, or another one (FR-002). */
export function AddressStep({
  locale,
  addresses,
  governorates,
  chosen,
  onChoose,
  draft,
  isFormOpen,
  onEdit,
  onUse,
  onSaved,
  onOutdated,
  form,
  shipping,
}: AddressStepProps) {
  const t = useTranslations("storefront.checkout.delivery");
  const saved = useTranslations("storefront.account.addresses");
  const isServed = (governorateId: number) => governorates.some(({ id }) => id === governorateId);
  const draftGovernorate = governorates.find(({ id }) => id === draft?.governorateId);
  const isDraftShown = draft && draftGovernorate && !isFormOpen;

  const card = (value: Chosen, label: ReactNode, about: ReactNode, more?: object) => (
    <ChoiceCard
      key={value}
      name="address"
      value={String(value)}
      checked={chosen === value}
      onChoose={() => onChoose(value)}
      label={label}
      locale={locale}
      {...more}
    >
      {about}
    </ChoiceCard>
  );

  return (
    <div className="grid grid-cols-1 gap-5">
      {(addresses.length > 0 || isDraftShown) && (
        <div role="radiogroup" aria-label={t("addresses")} className="grid grid-cols-1 gap-3">
          {addresses.map((address) =>
            card(
              address.id,
              <bdi>{nameOf(address)}</bdi>,
              <>
                <AddressLines address={address} />
                {chosen === address.id && <Delivery shipping={shipping} locale={locale} />}
              </>,
              {
                badge: address.isDefault && <Badge>{saved("default")}</Badge>,
                offBecause:
                  !(address.deliverable && isServed(address.governorateId)) &&
                  saved("notDeliverable", { governorate: address.governorate }),
              },
            ),
          )}
          {card(
            "other",
            t("other"),
            isDraftShown && (
              <>
                <AddressLines
                  address={{
                    ...draft,
                    governorate: draftGovernorate.name,
                    extraPhone: draft.extraPhone && `+20${draft.extraPhone}`,
                  }}
                />
                {chosen === "other" && <Delivery shipping={shipping} locale={locale} />}
              </>
            ),
            { badge: isDraftShown && <Badge>{t("onlyNow")}</Badge> },
          )}
        </div>
      )}
      {chosen === "other" && isDraftShown && (
        <Button variant="outline" className="justify-self-start" onClick={onEdit}>
          {t("edit")}
        </Button>
      )}
      {isFormOpen &&
        (governorates.length > 0 ? (
          <AddressForm
            locale={locale}
            governorates={governorates}
            order={{
              draft,
              canSave: addresses.length < MOST_ADDRESSES,
              onUse,
              labels: { save: t("save"), use: t("use") },
              form,
            }}
            onSaved={onSaved}
            onOutdated={onOutdated}
          />
        ) : (
          <Alert>{saved("notServing")}</Alert>
        ))}
    </div>
  );
}

/** What the delivery to the chosen address costs and how long it takes. */
function Delivery({ shipping, locale }: { shipping?: Quote["shipping"]; locale: Locale }) {
  const t = useTranslations("storefront.checkout.delivery");
  const { money, num } = useLocale(locale);
  if (!shipping) return <Skeleton className="mt-1 h-6 w-48" />;

  const { fee, isFree, deliveryDaysMin: from, deliveryDaysMax: to } = shipping;
  const days = { count: to, min: num(from), max: num(to) };
  return (
    <p className="mt-1 flex flex-wrap gap-x-4 font-medium text-ink">
      <span>{isFree ? t("free") : t("fee", { amount: money(fee) })}</span>
      <span>{from === to ? t("days", days) : t("daysRange", days)}</span>
    </p>
  );
}
