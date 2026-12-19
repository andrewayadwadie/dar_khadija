"use client";

import {
  Alert,
  Badge,
  Button,
  Checkbox,
  Icon,
  IconButton,
  TextField,
  useLocale,
} from "@dar-khadija/ui";
import { useTranslations } from "next-intl";
import { useId } from "react";
import { useFieldArray, useFormContext, useWatch } from "react-hook-form";
import { Card } from "@/components/Card";
import { SortableList } from "@/components/SortableList";
import { useReadOnly } from "../read-only";
import { type ContactValues, emptyPhone, MAX_PHONES } from "./contact";

/** On a wide screen the rows read as a table, and the labels of the fields are its header. */
const columns = "lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1.1fr)_minmax(0,1.3fr)_6.5rem_9rem_auto]";

export function PhonesCard() {
  const t = useTranslations("dashboard.store.contact");
  const { num } = useLocale();
  const group = useId();
  const readOnly = useReadOnly();
  const { control, register, setValue, getValues, formState } = useFormContext<ContactValues>();
  const { append, remove } = useFieldArray({ control, name: "phones", keyName: "key" });
  const phones = useWatch({ control, name: "phones" });
  const errors = formState.errors.phones;

  const choosePrimary = (chosen: number) =>
    getValues("phones").forEach((_, index) =>
      setValue(`phones.${index}.isPrimaryWhatsApp`, index === chosen, { shouldDirty: true }),
    );

  return (
    <Card title={t("phones")} lead={t("phonesLead")}>
      {readOnly && phones.length === 0 && (
        <p className="text-body-sm text-ink-muted">{t("noPhones")}</p>
      )}
      {!phones.some((phone) => phone.isPrimaryWhatsApp) && (
        <Alert tone="warning">{t("noPrimary")}</Alert>
      )}
      {phones.length > 0 && (
        <div>
          <div
            aria-hidden
            className={`hidden gap-3 border-b border-line pb-2 text-body-sm text-ink-muted lg:ps-13 lg:grid ${columns}`}
          >
            <span>{t("labelAr")}</span>
            <span>{t("labelEn")}</span>
            <span>{t("number")}</span>
            <span>{t("isWhatsApp")}</span>
            <span>{t("primary")}</span>
            {!readOnly && <span className="w-11" />}
          </div>
          <SortableList
            items={phones}
            label={t("phones")}
            look="lines"
            disabled={readOnly}
            nameOf={(phone) => phone.labelAr || phone.number || t("newPhone")}
            onReorder={(next) => setValue("phones", next, { shouldDirty: true })}
          >
            {(phone) => {
              const index = phones.findIndex(({ id }) => id === phone.id);
              const row = errors?.[index];
              const name = phone.labelAr || phone.number || t("newPhone");
              const whatsApp = register(`phones.${index}.isWhatsApp`);
              return (
                <div
                  role="group"
                  aria-label={name}
                  className={`grid grid-cols-2 items-start gap-3 ${columns} lg:[&_label[for$=-wide]]:sr-only`}
                >
                  <TextField
                    {...register(`phones.${index}.labelAr`)}
                    id={`${group}-${phone.id}-ar-wide`}
                    label={t("labelAr")}
                    readOnly={readOnly}
                    lang="ar"
                    dir="rtl"
                    error={row?.labelAr?.message}
                  />
                  <TextField
                    {...register(`phones.${index}.labelEn`)}
                    id={`${group}-${phone.id}-en-wide`}
                    label={t("labelEn")}
                    readOnly={readOnly}
                    lang="en"
                    dir="ltr"
                    error={row?.labelEn?.message}
                  />
                  <div className="col-span-2 lg:col-span-1">
                    <TextField
                      {...register(`phones.${index}.number`)}
                      id={`${group}-${phone.id}-number-wide`}
                      type="tel"
                      label={t("number")}
                      readOnly={readOnly}
                      error={row?.number?.message}
                    />
                  </div>
                  <Checkbox
                    {...whatsApp}
                    onChange={(event) => {
                      void whatsApp.onChange(event);
                      // Only a WhatsApp number can be the primary one.
                      if (!event.target.checked && phone.isPrimaryWhatsApp) choosePrimary(-1);
                    }}
                    label={t("whatsApp")}
                    disabled={readOnly}
                    className="mt-3"
                  />
                  <div className="flex h-12 items-center gap-2 text-body-sm">
                    {phone.isWhatsApp ? (
                      <label className="relative inline-flex cursor-pointer items-center gap-2">
                        <input
                          type="radio"
                          name={group}
                          checked={phone.isPrimaryWhatsApp}
                          disabled={readOnly}
                          onChange={() => choosePrimary(index)}
                          className="size-5.5 flex-none cursor-pointer appearance-none rounded-full border-[1.5px] border-line-strong bg-surface-raised checked:border-[6px] checked:border-accent-text"
                        />
                        {phone.isPrimaryWhatsApp ? (
                          <Badge tone="brand">{t("isPrimary")}</Badge>
                        ) : (
                          t("makePrimary")
                        )}
                      </label>
                    ) : (
                      <span className="text-ink-muted">{t("notAvailable")}</span>
                    )}
                  </div>
                  {!readOnly && (
                    <IconButton
                      icon="trash"
                      variant="quiet"
                      label={t("deleteRow", { name })}
                      className="mt-0.5 text-danger! max-lg:col-span-2 max-lg:justify-self-end"
                      onClick={() => remove(index)}
                    />
                  )}
                </div>
              );
            }}
          </SortableList>
        </div>
      )}
      <p className="flex max-w-narrow items-start gap-2 text-body-sm text-ink-muted">
        <Icon name="whatsapp" size={18} className="mt-px" />
        {t("phonesNote")}
      </p>
      {!readOnly && (
        <div className="flex flex-wrap items-center gap-3">
          <Button
            variant="outline"
            size="sm"
            iconStart="plus"
            disabled={phones.length >= MAX_PHONES}
            onClick={() => append(emptyPhone())}
          >
            {t("addPhone")}
          </Button>
          {phones.length >= MAX_PHONES && (
            <span className="text-body-sm text-ink-muted">
              {t("phoneLimit", { max: num(MAX_PHONES) })}
            </span>
          )}
        </div>
      )}
    </Card>
  );
}
