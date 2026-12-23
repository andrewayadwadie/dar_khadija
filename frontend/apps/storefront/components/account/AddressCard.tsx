"use client";

import { AlertPanel, Badge, Button } from "@dar-khadija/ui";
import { useTranslations } from "next-intl";
import { useId } from "react";
import { type Address, nameOf } from "@/lib/auth/useAddresses";
import { AddressLines } from "./AddressLines";

/** One saved address with what she can do with it. */
export function AddressCard({
  address,
  isBusy,
  onEdit,
  onMakeDefault,
  onDelete,
}: {
  address: Address;
  /** Her choice of this address as the default is on its way. */
  isBusy: boolean;
  onEdit: () => void;
  onMakeDefault: () => void;
  onDelete: () => void;
}) {
  const t = useTranslations("storefront.account.addresses");
  const id = useId();
  const name = nameOf(address);

  return (
    <li
      aria-labelledby={id}
      data-address={address.id}
      className="grid gap-4 rounded-lg bg-surface-raised p-5 shadow-sm md:p-6"
    >
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <h2
          id={id}
          tabIndex={-1}
          className="min-w-0 text-title-lg break-words text-ink-heading outline-none"
        >
          <bdi>{name}</bdi>
        </h2>
        {address.isDefault && <Badge tone="brand">{t("default")}</Badge>}
      </div>
      <div className="grid gap-1 text-body break-words text-ink">
        <AddressLines address={address} />
      </div>
      {!address.deliverable && (
        <AlertPanel tone="warning">
          {t("notDeliverable", { governorate: address.governorate })}
        </AlertPanel>
      )}
      <div className="flex flex-wrap gap-3">
        <Button variant="outline" data-edit aria-label={t("editNamed", { name })} onClick={onEdit}>
          {t("edit")}
        </Button>
        {!address.isDefault && (
          <Button
            variant="ghost"
            loading={isBusy}
            aria-label={t("makeDefaultNamed", { name })}
            onClick={onMakeDefault}
          >
            {t("makeDefault")}
          </Button>
        )}
        <Button variant="ghost" aria-label={t("deleteNamed", { name })} onClick={onDelete}>
          {t("delete")}
        </Button>
      </div>
    </li>
  );
}
