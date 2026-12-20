"use client";

import { ApiError, useApi } from "@dar-khadija/api-client";
import {
  Button,
  ColorSwatches,
  cx,
  Drawer,
  IconButton,
  Select,
  Switch,
  TextField,
  useLocale,
} from "@dar-khadija/ui";
import { zodResolver } from "@hookform/resolvers/zod";
import { useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { BilingualFields, type ContentLanguage } from "@/components/BilingualFields";
import { FormError } from "@/components/FormError";
import { useToast } from "@/components/ToastProvider";
import type { OpenDialog } from "@/lib/use-dialog-state";
import { useReadOnly } from "@/lib/write-access";
import { LIST } from "./KindTabs";
import {
  emptyValues,
  isHex,
  type Kind,
  LIMITS,
  type LookupValues,
  type LookupView,
  lookupName,
  lookupSchema,
  PRESETS,
  SIZE_GROUPS,
  toBody,
  toValues,
} from "./lookup-form";

const FORM = "lookup-form";
const ONE = "/api/v1/admin/lookups/{kind}/{id}";

export type LookupSubject = { kind: "new" } | { kind: "edit"; item: LookupView };

export function LookupDrawer({
  lookupKind,
  subject,
  dialog,
  items,
}: {
  lookupKind: Kind;
  subject: LookupSubject;
  dialog: OpenDialog;
  items: LookupView[];
}) {
  const t = useTranslations("dashboard.catalog.lookups");
  const { t: ui, lang } = useLocale();
  const editing = subject.kind === "edit" ? subject.item : undefined;
  const title = editing
    ? t("form.editTitle", { name: lookupName(lang, editing) })
    : t(`kinds.${lookupKind}.new`);

  return (
    <Drawer open={dialog.open} onClose={dialog.close} label={title} className="sm:max-w-130!">
      <div className="flex flex-none items-center justify-between gap-4 border-b border-line px-6 py-4.5">
        <h2 className="font-display text-heading-3 text-ink-heading">{title}</h2>
        <IconButton icon="close" variant="quiet" label={ui("close")} onClick={dialog.close} />
      </div>
      <LookupForm kind={lookupKind} item={editing} items={items} onDone={dialog.close} />
    </Drawer>
  );
}

function LookupForm({
  kind,
  item,
  items,
  onDone,
}: {
  kind: Kind;
  item?: LookupView;
  items: LookupView[];
  onDone: () => void;
}) {
  const t = useTranslations("dashboard.catalog.lookups.form");
  const tGroups = useTranslations("dashboard.catalog.lookups.groups");
  const tCommon = useTranslations("dashboard.common");
  const { lang } = useLocale();
  const toast = useToast();
  const readOnly = useReadOnly();
  const api = useApi();
  const queryClient = useQueryClient();
  const create = api.useMutation("post", LIST);
  const update = api.useMutation("put", ONE);

  const form = useForm<LookupValues>({
    resolver: zodResolver(lookupSchema(kind, t)),
    defaultValues: item ? toValues(item) : emptyValues(),
  });
  const { errors } = form.formState;
  const [nameAr, nameEn, hex] = useWatch({
    control: form.control,
    name: ["nameAr", "nameEn", "hex"],
  });
  const pending = create.isPending || update.isPending;
  // Opens the language whose name is missing, so that its message shows.
  const [language, setLanguage] = useState<ContentLanguage>("ar");
  const sizes = kind === "sizes";

  /** A refusal the field itself explains is not said again above the form. */
  const onField = (failure: unknown) =>
    failure instanceof ApiError && (failure.code === "SLUG_TAKEN" || failure.code === "SIZE_TAKEN");

  /** The API names what it refused; the matching field says so. */
  function showRefusal(failure: unknown) {
    if (!(failure instanceof ApiError)) return;
    if (failure.code === "SLUG_TAKEN") form.setError("slug", { message: t("slugTaken") });
    if (failure.code === "SIZE_TAKEN") form.setError("code", { message: t("codeTaken") });
    for (const [field, messages] of Object.entries(failure.errors ?? {})) {
      if (field in form.getValues()) {
        form.setError(field as keyof LookupValues, { message: messages[0] });
      }
    }
  }

  async function save(values: LookupValues) {
    const path = { kind };
    try {
      if (item) {
        await update.mutateAsync({
          params: { path: { ...path, id: item.id } },
          body: toBody(kind, values),
        });
        toast("success", t("saved"));
      } else {
        await create.mutateAsync({ params: { path }, body: toBody(kind, values) });
        toast("success", t("created"));
      }
      void queryClient.invalidateQueries({ queryKey: ["get", LIST] });
      onDone();
    } catch (failure) {
      showRefusal(failure);
    }
  }

  const field = (name: keyof LookupValues) => ({
    ...form.register(name),
    error: errors[name]?.message,
    readOnly,
  });

  // The storefront's swatches with this colour among the others, as shoppers will see them.
  const previewName = (lang === "ar" ? nameAr : nameEn) || t("previewName");
  const preview = [
    ...items
      .filter((other) => other.isActive && other.hex && other.id !== item?.id)
      .slice(0, 5)
      .map((other) => ({ name: lookupName(lang, other), hex: other.hex ?? "" })),
    { name: previewName, hex: isHex(hex) ? hex : "transparent" },
  ];

  return (
    <>
      <form
        id={FORM}
        noValidate
        onSubmit={form.handleSubmit(save, (invalid) => {
          if (invalid.nameAr) setLanguage("ar");
          else if (invalid.nameEn) setLanguage("en");
        })}
        className="grid min-h-0 flex-1 content-start gap-5 overflow-y-auto overscroll-contain p-6"
      >
        <FormError
          error={onField(create.error ?? update.error) ? null : (create.error ?? update.error)}
        />
        {sizes ? (
          <div className="grid gap-4 sm:grid-cols-2">
            <TextField
              {...field("code")}
              label={t("code")}
              hint={t("codeHint")}
              dir="ltr"
              maxLength={LIMITS.code}
            />
            <Select
              {...form.register("group")}
              label={t("group")}
              hint={item ? t("groupHint") : undefined}
              error={errors.group?.message}
              disabled={readOnly}
              options={SIZE_GROUPS.map((group) => ({ value: group, label: tGroups(group) }))}
            />
          </div>
        ) : (
          <>
            <BilingualFields
              label={t("names")}
              language={language}
              onLanguageChange={setLanguage}
              missing={{ ar: nameAr.trim() ? [] : ["nameAr"], en: nameEn.trim() ? [] : ["nameEn"] }}
            >
              {(language, text) =>
                language === "ar" ? (
                  <TextField
                    key="ar"
                    {...field("nameAr")}
                    {...text}
                    label={t("nameAr")}
                    maxLength={LIMITS.name}
                  />
                ) : (
                  <TextField
                    key="en"
                    {...field("nameEn")}
                    {...text}
                    label={t("nameEn")}
                    maxLength={LIMITS.name}
                  />
                )
              }
            </BilingualFields>
            <TextField
              {...field("slug")}
              label={t("slug")}
              hint={item ? t("slugHint") : t("slugNew")}
              dir="ltr"
              maxLength={LIMITS.slug}
            />
          </>
        )}

        {kind === "colors" && (
          <fieldset className="grid gap-3">
            <legend className="mb-1 text-label text-ink">{t("swatch")}</legend>
            <div role="group" aria-label={t("presets")} className="flex flex-wrap gap-2">
              {PRESETS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  disabled={readOnly}
                  aria-label={t("preset", { hex: preset })}
                  aria-pressed={hex.toUpperCase() === preset}
                  onClick={() => form.setValue("hex", preset, { shouldDirty: true })}
                  className={cx(
                    "grid size-10 place-items-center rounded-pill border-2",
                    hex.toUpperCase() === preset ? "border-ink" : "border-transparent",
                  )}
                >
                  <span
                    style={{ background: preset }}
                    className="size-7.5 rounded-pill inset-ring inset-ring-line-strong"
                  />
                </button>
              ))}
            </div>
            <TextField
              {...field("hex")}
              label={t("hex")}
              hint={t("hexHint")}
              dir="ltr"
              maxLength={7}
            />
            <div className="grid gap-2 rounded-md bg-surface-brand p-4">
              <span className="text-label text-ink">{t("preview")}</span>
              <ColorSwatches colors={preview} value={previewName} label={previewName} />
            </div>
          </fieldset>
        )}

        {kind === "age-groups" && (
          <div className="grid gap-4 sm:grid-cols-2">
            <TextField
              {...field("minAge")}
              label={t("minAge")}
              inputMode="numeric"
              dir="ltr"
              maxLength={2}
            />
            <TextField
              {...field("maxAge")}
              label={t("maxAge")}
              hint={t("ageHint", { max: LIMITS.oldestAge })}
              inputMode="numeric"
              dir="ltr"
              maxLength={2}
            />
          </div>
        )}

        <div className="rounded-md bg-surface-brand p-4">
          <Controller
            control={form.control}
            name="isActive"
            render={({ field: active }) => (
              <Switch
                label={t("isActive")}
                description={t("isActiveHint")}
                checked={active.value}
                onChange={(event) => active.onChange(event.target.checked)}
                disabled={readOnly}
              />
            )}
          />
        </div>
      </form>
      {!readOnly && (
        <div className="flex flex-none flex-wrap items-center gap-3 border-t border-line px-6 py-4">
          <Button type="submit" form={FORM} loading={pending}>
            {item ? t("save") : t("create")}
          </Button>
          <Button variant="ghost" onClick={onDone}>
            {tCommon("cancel")}
          </Button>
        </div>
      )}
    </>
  );
}
