"use client";

import { useApi } from "@dar-khadija/api-client";
import {
  Alert,
  Button,
  cx,
  Drawer,
  Icon,
  IconButton,
  Skeleton,
  TextField,
  useLocale,
} from "@dar-khadija/ui";
import { zodResolver } from "@hookform/resolvers/zod";
import { useQueryClient } from "@tanstack/react-query";
import {
  Eye,
  EyeOff,
  Gift,
  LayoutTemplate,
  Mail,
  MessageSquareQuote,
  Shirt,
  ShoppingBag,
  Star,
} from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { Controller, FormProvider, type Path, useFormContext, useWatch } from "react-hook-form";
import { Card } from "@/components/Card";
import { FormError } from "@/components/FormError";
import { ImageField } from "@/components/ImageField";
import { LoadError } from "@/components/PageGuard";
import { SortableList } from "@/components/SortableList";
import { useToast } from "@/components/ToastProvider";
import { useSettingsForm } from "@/lib/use-settings-form";
import { Conflict } from "../Conflict";
import { useReadOnly } from "../read-only";
import { SaveBar } from "../SaveBar";
import {
  buttonFields,
  countRange,
  type HomeSectionsSettings,
  type HomeSectionsValues,
  type HomeSectionType,
  homeSectionsSchema,
  kindOf,
  merge,
  type SectionRow,
  textFields,
  toRequest,
  toValues,
  versionOf,
} from "./home-sections";

const SECTIONS = "/api/v1/admin/home-sections";

const icons = {
  Hero: LayoutTemplate,
  BestSellers: Star,
  CategoryRows: Shirt,
  NewIn: ShoppingBag,
  CustomerReviews: MessageSquareQuote,
  PromoBand: Gift,
  Newsletter: Mail,
} satisfies Record<HomeSectionType, unknown>;

/** The sizes the storefront shows the pictures at, for the empty picture field. */
const pictureSizes: Partial<Record<HomeSectionType, [number, number]>> = {
  Hero: [2400, 1000],
  PromoBand: [2400, 600],
};

export function HomeSectionsTab() {
  const t = useTranslations("dashboard.common");
  const { data: saved, isError, refetch } = useApi().useQuery("get", SECTIONS);

  if (saved) return <HomeSectionsForm saved={saved} />;
  if (isError) return <LoadError onRetry={() => void refetch()} />;
  return (
    <div role="status" aria-label={t("loading")} className="grid gap-6">
      <Skeleton className="h-200 rounded-lg!" />
    </div>
  );
}

function HomeSectionsForm({ saved }: { saved: HomeSectionsSettings }) {
  const t = useTranslations("dashboard.store.homeSections");
  const tStore = useTranslations("dashboard.store");
  const { num } = useLocale();
  const toast = useToast();
  const api = useApi();
  const queryClient = useQueryClient();
  const query = api.queryOptions("get", SECTIONS);
  const { mutateAsync } = api.useMutation("put", SECTIONS);
  const readOnly = useReadOnly();
  /** The section whose settings are in the drawer, by id. Kept while the drawer closes. */
  const [editing, setEditing] = useState<{ id: number; open: boolean } | null>(null);

  const {
    form,
    submit,
    isDirty,
    isSaving,
    error,
    errorCount,
    conflict,
    base,
    discard,
    takeLatest,
    applyMine,
  } = useSettingsForm<HomeSectionsValues, HomeSectionsSettings, string>({
    saved,
    versionOf,
    toValues,
    resolver: zodResolver(homeSectionsSchema(tStore, num)),
    save: (values) => mutateAsync({ body: toRequest(values) }),
    loadLatest: () => queryClient.fetchQuery({ ...query, staleTime: 0 }),
    merge,
    onSaved(next) {
      queryClient.setQueryData(query.queryKey, next);
      toast("success", tStore("saved"));
    },
    onMistakes(fields) {
      // The first mistake is in the drawer of its section; the others are marked in the list.
      const first = fields.find((field) => /^sections\.\d+\./.test(field));
      const index = first && Number(first.split(".")[1]);
      const id = typeof index === "number" ? form.getValues("sections")[index]?.id : undefined;
      if (!first || id === undefined) return;
      setEditing({ id, open: true });
      // After the drawer is open.
      requestAnimationFrame(() => form.setFocus(first as Path<HomeSectionsValues>));
    },
  });

  const rows = useWatch({ control: form.control, name: "sections" });
  const nameOf = (row: SectionRow) => t(`types.${row.type}`);

  function differences(latest: HomeSectionsValues) {
    const mine = form.getValues("sections");
    const labels: Partial<Record<keyof SectionRow, string>> = {
      isVisible: t("hidden"),
      ...Object.fromEntries(
        [...textFields, ...buttonFields].map(({ name }) => [name, t(name)] as const),
      ),
      buttonLink: t("buttonLink"),
      imageUrl: t("heroImage"),
      itemCount: t("productCount"),
    };
    const shown = (value: unknown) =>
      typeof value === "boolean" ? (value ? "–" : t("hidden")) : String(value ?? "");
    const order = (list: SectionRow[]) => list.map(nameOf).join("، ");
    const changed = mine.flatMap((row) => {
      const other = latest.sections.find(({ id }) => id === row.id);
      if (!other) return [];
      return (Object.keys(labels) as (keyof SectionRow)[])
        .filter((key) => row[key] !== other[key])
        .map((key) => ({
          field: `${nameOf(row)}: ${labels[key]}`,
          mine: shown(row[key]),
          latest: shown(other[key]),
          ltr: key.endsWith("En") || key === "buttonLink" || key === "imageUrl",
        }));
    });
    return order(mine) === order(latest.sections)
      ? changed
      : [{ field: t("order"), mine: order(mine), latest: order(latest.sections) }, ...changed];
  }

  return (
    <FormProvider {...form}>
      <form noValidate onSubmit={submit} className="grid grid-cols-1 gap-6">
        {conflict && (
          <Conflict
            savedAt={conflict.savedAt}
            savedBy={conflict.savedBy}
            differences={differences(toValues(conflict))}
            onTakeLatest={takeLatest}
            onApplyMine={applyMine}
          />
        )}
        {errorCount > 0 && (
          <Alert tone="danger" title={tStore("errors.title")}>
            {tStore("errors.lead", { count: errorCount })}
          </Alert>
        )}
        <FormError error={error} />

        <Card title={t("title")} lead={readOnly ? undefined : t("lead")}>
          <SortableList
            items={rows}
            label={t("order")}
            disabled={readOnly}
            nameOf={nameOf}
            onReorder={(moved) => form.setValue("sections", moved, { shouldDirty: true })}
          >
            {(row) => (
              <Section
                index={rows.findIndex(({ id }) => id === row.id)}
                onEdit={() => setEditing({ id: row.id, open: true })}
              />
            )}
          </SortableList>
        </Card>

        <SettingsDrawer
          index={rows.findIndex(({ id }) => id === editing?.id)}
          open={editing?.open ?? false}
          onClose={() => setEditing((now) => now && { ...now, open: false })}
        />

        {!readOnly && (
          <SaveBar
            state={
              conflict ? "conflict" : errorCount > 0 ? "errors" : isDirty ? "unsaved" : "saved"
            }
            saving={isSaving}
            savedAt={base.savedAt}
            savedBy={base.savedBy}
            onDiscard={discard}
          />
        )}
      </form>
    </FormProvider>
  );
}

interface SectionProps {
  index: number;
  onEdit: () => void;
}

/** One section: its name and what it shows, the eye, and the button to its settings. */
function Section({ index, onEdit }: SectionProps) {
  const t = useTranslations("dashboard.store.homeSections");
  const { num } = useLocale();
  const { control, setValue, formState } = useFormContext<HomeSectionsValues>();
  const readOnly = useReadOnly();
  const row = useWatch({ control, name: `sections.${index}` });
  const hasMistakes = formState.errors.sections?.[index] !== undefined;
  const name = t(`types.${row.type}`);
  const count = Number(row.itemCount) || 0;
  const counted = t(row.type === "CustomerReviews" ? "reviews" : "products", {
    count,
    shown: num(count),
  });

  return (
    <div className="grid gap-3">
      {/* On a phone the buttons move under the name. */}
      <div className="flex flex-wrap items-center gap-3">
        <span
          aria-hidden
          className={cx(
            "hidden size-11 flex-none place-items-center rounded-full sm:grid",
            "bg-surface-sunken",
            row.isVisible ? "text-secondary" : "text-ink-muted",
          )}
        >
          <Icon name={icons[row.type]} size={20} />
        </span>
        <div className="grid min-w-48 flex-1 gap-0.5">
          <h3 className="text-title text-ink">{name}</h3>
          <p className="text-body-sm text-ink-muted">
            {t(`summaries.${row.type}`, { count: counted })}
          </p>
          {hasMistakes && <p className="text-body-sm text-danger">{t("mistakes")}</p>}
        </div>
        <div className="ms-auto flex items-center gap-2">
          {!row.isVisible && <span className="text-label text-ink-muted">{t("hidden")}</span>}
          {!readOnly && (
            <IconButton
              icon={row.isVisible ? Eye : EyeOff}
              label={t(row.isVisible ? "hide" : "show", { name })}
              variant="outline"
              onClick={() =>
                setValue(`sections.${index}.isVisible`, !row.isVisible, { shouldDirty: true })
              }
            />
          )}
          <Button
            size="sm"
            variant="outline"
            aria-haspopup="dialog"
            aria-label={t(readOnly ? "viewOf" : "editOf", { name })}
            onClick={onEdit}
          >
            {t(readOnly ? "view" : "edit")}
          </Button>
        </div>
      </div>
    </div>
  );
}

/** The settings of one section, at the side. Saving is still the save bar's, for every section at once. */
function SettingsDrawer({
  index,
  open,
  onClose,
}: {
  index: number;
  open: boolean;
  onClose: () => void;
}) {
  const t = useTranslations("dashboard.store.homeSections");
  const { t: ui } = useLocale();
  const readOnly = useReadOnly();
  const { control } = useFormContext<HomeSectionsValues>();
  const row = useWatch({ control, name: `sections.${index}` }) as SectionRow | undefined;
  const title = row ? t("settingsOf", { name: t(`types.${row.type}`) }) : "";

  return (
    <Drawer open={open && row !== undefined} onClose={onClose} label={title} className="max-w-140!">
      <div className="flex flex-none items-center justify-between gap-4 border-b border-line px-6 py-4.5">
        <h2 className="font-display text-heading-3 text-ink-heading">{title}</h2>
        <IconButton icon="close" variant="quiet" label={ui("close")} onClick={onClose} />
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-6">
        {row && <Settings index={index} row={row} />}
      </div>
      <div className="flex flex-none flex-wrap items-center gap-3 border-t border-line px-6 py-4">
        <Button variant="secondary" onClick={onClose}>
          {t(readOnly ? "close" : "done")}
        </Button>
        {!readOnly && <p className="text-body-sm text-ink-muted">{t("doneNote")}</p>}
      </div>
    </Drawer>
  );
}

/** The fields of one section, by its kind. */
function Settings({ index, row }: { index: number; row: SectionRow }) {
  const t = useTranslations("dashboard.store.homeSections");
  const tStore = useTranslations("dashboard.store");
  const { num } = useLocale();
  const readOnly = useReadOnly();
  const { register, control, formState } = useFormContext<HomeSectionsValues>();
  const errors = formState.errors.sections?.[index];
  const kind = kindOf(row.type);
  const path = `sections.${index}` as const;
  const counter = (value: string, max: number) =>
    tStore("counter", { count: num(value.trim().length), max: num(max) });

  const text = ({ name, lang, max }: { name: keyof SectionRow; lang: string; max: number }) => (
    <TextField
      key={name}
      {...register(`${path}.${name}` as Path<HomeSectionsValues>)}
      readOnly={readOnly}
      label={t(name as "titleAr")}
      hint={counter(String(row[name] ?? ""), max)}
      error={errors?.[name]?.message}
      lang={lang}
      dir={lang === "ar" ? "rtl" : "ltr"}
    />
  );

  return (
    <div className="grid gap-5">
      {kind === "banner" && (
        <Controller
          control={control}
          name={`${path}.imageUrl`}
          render={({ field, fieldState }) => {
            const label = t(row.type === "Hero" ? "heroImage" : "promoImage");
            const [width, height] = pictureSizes[row.type] ?? [0, 0];
            const plain = { useGrouping: false };
            return (
              <ImageField
                label={label}
                placeholder={t("imagePlaceholder", {
                  name: label,
                  size: `${num(width, plain)}×${num(height, plain)}`,
                })}
                value={field.value}
                onChange={(url) => field.onChange(url)}
                error={fieldState.error?.message}
                readOnly={readOnly}
                className="w-full"
              />
            );
          }}
        />
      )}
      <div className="grid gap-5">
        {textFields.map(text)}
        {kind === "banner" && (
          <>
            {buttonFields.map(text)}
            <TextField
              {...register(`${path}.buttonLink`)}
              readOnly={readOnly}
              label={t("buttonLink")}
              hint={t("linkHint")}
              error={errors?.buttonLink?.message}
              dir="ltr"
              inputMode="url"
              autoComplete="off"
            />
          </>
        )}
        {kind === "list" && (
          <TextField
            {...register(`${path}.itemCount`)}
            readOnly={readOnly}
            label={t(
              row.type === "CustomerReviews"
                ? "reviewCount"
                : row.type === "CategoryRows"
                  ? "productCountRow"
                  : "productCount",
            )}
            hint={t("countHint", {
              min: num(countRange(row.type).min),
              max: num(countRange(row.type).max),
            })}
            error={errors?.itemCount?.message}
            inputMode="numeric"
            className="max-w-40"
          />
        )}
      </div>
      {kind === "none" && <p className="text-body-sm text-ink-muted">{t("noSettings")}</p>}
    </div>
  );
}
