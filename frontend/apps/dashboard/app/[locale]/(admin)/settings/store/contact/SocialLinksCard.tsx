"use client";

import {
  Button,
  Icon,
  IconButton,
  Select,
  SocialIcon,
  socialPlatforms,
  Switch,
  TextField,
  useLocale,
  useSocialName,
} from "@dar-khadija/ui";
import { GripVertical } from "lucide-react";
import { useTranslations } from "next-intl";
import { useFieldArray, useFormContext, useWatch } from "react-hook-form";
import { Card } from "@/components/Card";
import { SortableList } from "@/components/SortableList";
import { useReadOnly } from "../read-only";
import { type ContactValues, emptyLink, isWebAddress, MAX_LINKS, newId } from "./contact";

export function SocialLinksCard() {
  const t = useTranslations("dashboard.store.contact");
  const { num } = useLocale();
  const nameOf = useSocialName();
  const readOnly = useReadOnly();
  const { control, register, setValue, getValues, setError, formState } =
    useFormContext<ContactValues>();
  const { append, remove } = useFieldArray({ control, name: "socialLinks", keyName: "key" });
  const links = useWatch({ control, name: "socialLinks" });
  const { errors } = formState;
  const isFull = links.length >= MAX_LINKS;

  function add() {
    const { platform, url } = getValues("newLink");
    if (!isWebAddress(url)) {
      setError("newLink.url", { type: "custom", message: t("urlInvalid") }, { shouldFocus: true });
      return;
    }
    append({ id: newId(), platform, url: url.trim(), isActive: true }, { shouldFocus: false });
    setValue("newLink", emptyLink(), { shouldDirty: true, shouldValidate: true });
  }

  return (
    <Card title={t("links")} lead={t("linksLead")}>
      {readOnly && links.length === 0 && (
        <p className="text-body-sm text-ink-muted">{t("noLinks")}</p>
      )}
      {links.length > 0 && (
        <SortableList
          items={links}
          label={t("links")}
          disabled={readOnly}
          nameOf={(link) => nameOf(link.platform)}
          onReorder={(next) => setValue("socialLinks", next, { shouldDirty: true })}
        >
          {(link) => {
            const index = links.findIndex(({ id }) => id === link.id);
            const name = nameOf(link.platform);
            return (
              <div
                role="group"
                aria-label={name}
                className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2 md:grid-cols-[9.5rem_minmax(0,1fr)_auto_auto]"
              >
                <span className="flex items-center gap-2.5 text-label">
                  <span className="grid size-10 flex-none place-items-center rounded-full bg-surface-brand text-ink-heading">
                    <SocialIcon platform={link.platform} />
                  </span>
                  {name}
                </span>
                <div className="max-md:order-2 max-md:col-span-full">
                  <TextField
                    {...register(`socialLinks.${index}.url`)}
                    type="url"
                    aria-label={t("urlOf", { name })}
                    readOnly={readOnly}
                    error={errors.socialLinks?.[index]?.url?.message}
                  />
                </div>
                <Switch
                  {...register(`socialLinks.${index}.isActive`)}
                  disabled={readOnly}
                  className="flex-row-reverse justify-end gap-2! max-md:order-3 max-md:col-span-full md:justify-between"
                  label={
                    <span className="inline-block min-w-10 text-body-sm font-normal text-ink-muted">
                      <span className="sr-only">{name}: </span>
                      {t(link.isActive ? "visible" : "hidden")}
                    </span>
                  }
                />
                {!readOnly && (
                  <IconButton
                    icon="trash"
                    variant="quiet"
                    label={t("deleteRow", { name })}
                    className="text-danger!"
                    onClick={() => remove(index)}
                  />
                )}
              </div>
            );
          }}
        </SortableList>
      )}
      {readOnly ? null : (
        <p className="flex max-w-narrow items-start gap-2 text-body-sm text-ink-muted">
          <Icon name={GripVertical} size={18} className="mt-px" />
          {t("linksNote")}
        </p>
      )}
      {readOnly ? null : isFull ? (
        <p className="text-body-sm text-ink-muted">{t("linkLimit", { max: num(MAX_LINKS) })}</p>
      ) : (
        <div className="grid items-start gap-3 md:grid-cols-[13rem_minmax(0,1fr)_auto]">
          <Select
            {...register("newLink.platform")}
            label={t("platform")}
            options={socialPlatforms.map((value) => ({ value, label: nameOf(value) }))}
          />
          <TextField
            {...register("newLink.url")}
            type="url"
            label={t("url")}
            placeholder="https://"
            error={errors.newLink?.url?.message}
            onKeyDown={(event) => {
              // Enter adds the link. It does not save the whole tab.
              if (event.key !== "Enter") return;
              event.preventDefault();
              add();
            }}
          />
          <Button variant="outline" iconStart="plus" onClick={add} className="md:mt-6.5">
            {t("addLink")}
          </Button>
        </div>
      )}
    </Card>
  );
}
