"use client";

import { Button, Checkbox, cx, Icon, Switch, TextField, useLocale } from "@dar-khadija/ui";
import { GripVertical } from "lucide-react";
import { useTranslations } from "next-intl";
import { useId, useState } from "react";
import { Controller, type FieldPath, useFormContext, useWatch } from "react-hook-form";
import { Card } from "@/components/Card";
import { Choices } from "@/components/Choices";
import { SortableList } from "@/components/SortableList";
import { useToast } from "@/components/ToastProvider";
import { useReadOnly } from "../read-only";
import { latin } from "@/lib/latin";
import {
  FIRST_ROWS,
  type GovernorateRow,
  LIMITS,
  missingForActive,
  reorderWithin,
  type ShippingValues,
} from "./shipping";

type Filter = "all" | "active" | "inactive";

/** Checkbox, name, fee, delivery days, on/off. The handle of SortableList comes before them. */
const columns =
  "grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2 md:grid-cols-[auto_minmax(7rem,1fr)_9rem_minmax(14rem,auto)_8rem]";

/** Spaces and the forms of alef and yeh that people type interchangeably. */
const simple = (text: string) =>
  text
    .trim()
    .toLowerCase()
    .replace(/[أإآ]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/ة/g, "ه")
    .replace(/\s+/g, " ");

export function GovernoratesCard({ reveal }: { reveal: number }) {
  const t = useTranslations("dashboard.store.shipping");
  const { num, lang } = useLocale();
  const { control, setValue } = useFormContext<ShippingValues>();
  const readOnly = useReadOnly();
  const rows = useWatch({ control, name: "governorates" });
  const [filter, setFilter] = useState<Filter>("all");
  const [search, setSearch] = useState("");
  const [showAll, setShowAll] = useState(false);
  const [selected, setSelected] = useState<number[]>([]);

  // A mistake may be in a row that is hidden now.
  const [revealed, setRevealed] = useState(reveal);
  if (reveal !== revealed) {
    setRevealed(reveal);
    setFilter("all");
    setSearch("");
    setShowAll(true);
  }

  const nameOf = (row: GovernorateRow) => (lang === "ar" ? row.nameAr : row.nameEn);
  const activeCount = rows.filter((row) => row.isActive).length;
  const matching = rows.filter(
    (row) =>
      (filter === "all" || row.isActive === (filter === "active")) &&
      (!search.trim() ||
        simple(row.nameAr).includes(simple(search)) ||
        simple(row.nameEn).includes(simple(search))),
  );
  const isFiltered = filter !== "all" || search.trim() !== "";
  const visible = isFiltered || showAll ? matching : matching.slice(0, FIRST_ROWS);
  const hidden = matching.length - visible.length;
  const allVisibleSelected = visible.length > 0 && visible.every(({ id }) => selected.includes(id));

  function toggleAll(on: boolean) {
    const ids = visible.map(({ id }) => id);
    setSelected((now) =>
      on ? [...new Set([...now, ...ids])] : now.filter((id) => !ids.includes(id)),
    );
  }

  return (
    <Card title={t("governorates")} lead={t("governoratesLead")}>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <Choices
          label={t("filter")}
          hideLabel
          look="chips"
          value={filter}
          onChange={setFilter}
          options={[
            { value: "all", label: t("all", { count: num(rows.length) }) },
            { value: "active", label: t("active", { count: num(activeCount) }) },
            { value: "inactive", label: t("inactive", { count: num(rows.length - activeCount) }) },
          ]}
        />
        <TextField
          type="search"
          iconStart="search"
          aria-label={t("search")}
          placeholder={t("search")}
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          className="w-full rounded-pill! md:w-80"
        />
      </div>

      {selected.length > 0 && <SharedFee selected={selected} onDone={() => setSelected([])} />}

      <div className="overflow-hidden rounded-md border border-line">
        <div className="flex items-center gap-2 border-b border-line bg-surface-sunken py-3 pe-3 text-label text-ink-muted max-sm:ps-3">
          <span className="w-11 flex-none max-sm:hidden" />
          <div className={cx(columns, "flex-1")}>
            {/* Read-only, there is nothing to do with a selection. */}
            {readOnly ? (
              <span />
            ) : (
              <Checkbox
                label={<span className="sr-only">{t("selectAll")}</span>}
                checked={allVisibleSelected}
                disabled={visible.length === 0}
                onChange={(event) => toggleAll(event.target.checked)}
                className="gap-0!"
              />
            )}
            <span aria-hidden>{t("name")}</span>
            <span aria-hidden className="max-md:hidden">
              {t("fee")}
            </span>
            <span aria-hidden className="max-md:hidden">
              {t("days")}
            </span>
            <span aria-hidden className="max-md:hidden">
              {t("delivery")}
            </span>
          </div>
        </div>
        {visible.length === 0 ? (
          <p className="px-4 py-6 text-center text-body-sm text-ink-muted">{t("noMatch")}</p>
        ) : (
          <SortableList
            items={visible}
            label={t("governorates")}
            nameOf={nameOf}
            look="lines"
            disabled={readOnly}
            onReorder={(moved) =>
              setValue("governorates", reorderWithin(rows, moved), { shouldDirty: true })
            }
          >
            {(row) => (
              <Row
                index={rows.findIndex(({ id }) => id === row.id)}
                name={nameOf(row)}
                isSelected={selected.includes(row.id)}
                onSelect={(on) =>
                  setSelected((now) => (on ? [...now, row.id] : now.filter((id) => id !== row.id)))
                }
              />
            )}
          </SortableList>
        )}
        {!isFiltered && (hidden > 0 || showAll) && matching.length > FIRST_ROWS && (
          <div className="border-t border-line py-3 text-center">
            <Button variant="link" onClick={() => setShowAll(!showAll)}>
              {showAll
                ? t("showFirst", { count: num(FIRST_ROWS) })
                : t("showRest", { count: num(hidden) })}
            </Button>
          </div>
        )}
      </div>
      {!readOnly && (
        <p className="flex max-w-narrow items-start gap-2 text-body-sm text-ink-muted">
          <Icon name={GripVertical} size={18} className="mt-px" />
          {t("orderNote")}
        </p>
      )}
    </Card>
  );
}

interface RowProps {
  index: number;
  name: string;
  isSelected: boolean;
  onSelect: (on: boolean) => void;
}

function Row({ index, name, isSelected, onSelect }: RowProps) {
  const t = useTranslations("dashboard.store.shipping");
  const { control, register, setError, setFocus, clearErrors, getValues, formState } =
    useFormContext<ShippingValues>();
  const messageId = useId();
  const readOnly = useReadOnly();
  const path = `governorates.${index}` as const;
  const errors = formState.errors.governorates?.[index];
  const isActive = useWatch({ control, name: `${path}.isActive` });
  const messages = [
    ...new Set(
      [errors?.shippingFee, errors?.deliveryDaysMin, errors?.deliveryDaysMax].flatMap((error) =>
        error?.message ? [error.message] : [],
      ),
    ),
  ];

  /** Without the message of TextField: the row has one line for all of them. */
  const number = (
    field: "shippingFee" | "deliveryDaysMin" | "deliveryDaysMax",
    label: string,
    width: string,
  ) => {
    const isInvalid = errors?.[field] !== undefined;
    return (
      <TextField
        {...register(`${path}.${field}`)}
        aria-invalid={isInvalid || undefined}
        aria-describedby={isInvalid ? messageId : undefined}
        inputMode={field === "shippingFee" ? "decimal" : "numeric"}
        aria-label={label}
        readOnly={readOnly}
        className={cx(width, isInvalid && "border-danger!")}
      />
    );
  };

  return (
    <div role="group" aria-label={name} className="grid gap-2">
      <div className={columns}>
        {readOnly ? (
          <span />
        ) : (
          <Checkbox
            label={<span className="sr-only">{t("select", { name })}</span>}
            checked={isSelected}
            onChange={(event) => onSelect(event.target.checked)}
            className="gap-0!"
          />
        )}
        <span className="text-label text-ink">{name}</span>
        <div className="flex items-center gap-2 max-md:order-3 max-md:col-span-full">
          {number("shippingFee", t("feeOf", { name }), "w-24")}
          <span aria-hidden className="text-body-sm text-ink-muted">
            {t("currency")}
          </span>
        </div>
        <div className="flex items-center gap-2 max-md:order-4 max-md:col-span-full">
          {number("deliveryDaysMin", t("daysMinOf", { name }), "w-16")}
          <span className="text-body-sm text-ink-muted">{t("to")}</span>
          {number("deliveryDaysMax", t("daysMaxOf", { name }), "w-16")}
          <span className="text-body-sm text-ink-muted">{t("daysUnit")}</span>
        </div>
        <Controller
          control={control}
          name={`${path}.isActive`}
          render={({ field }) => (
            <Switch
              name={field.name}
              checked={field.value}
              disabled={readOnly}
              onBlur={field.onBlur}
              onChange={(event) => {
                if (event.target.checked) {
                  // Refused here, as the API would: she sees what is missing at once.
                  const missing = missingForActive(getValues(path));
                  if (missing.length > 0) {
                    for (const name of missing) {
                      setError(`${path}.${name}` as FieldPath<ShippingValues>, {
                        type: "custom",
                        message: t("neededToActivate"),
                      });
                    }
                    setFocus(`${path}.${missing[0]}` as FieldPath<ShippingValues>);
                    return;
                  }
                }
                clearErrors(path);
                field.onChange(event.target.checked);
              }}
              className="flex-row-reverse justify-end gap-2!"
              label={
                <span
                  className={cx(
                    "inline-block min-w-12 text-body-sm font-normal",
                    isActive ? "text-ink" : "text-ink-muted",
                  )}
                >
                  <span className="sr-only">{t("deliveryTo", { name })}: </span>
                  {t(isActive ? "available" : "stopped")}
                </span>
              }
            />
          )}
        />
      </div>
      {messages.length > 0 && (
        <p id={messageId} className="flex items-start gap-1.5 text-body-sm text-danger">
          <Icon name="alert" size={16} className="mt-0.5 flex-none" />
          {messages.join(" ")}
        </p>
      )}
    </div>
  );
}

/** One fee and delivery time for every selected governorate. It fills the form; saving is separate. */
function SharedFee({ selected, onDone }: { selected: number[]; onDone: () => void }) {
  const t = useTranslations("dashboard.store.shipping");
  const { num } = useLocale();
  const toast = useToast();
  const { getValues, setValue, trigger } = useFormContext<ShippingValues>();
  const [fee, setFee] = useState("");
  const [min, setMin] = useState("");
  const [max, setMax] = useState("");
  const [problem, setProblem] = useState<string>();

  async function apply() {
    const [typedFee, typedMin, typedMax] = [latin(fee), latin(min), latin(max)];
    if (!typedFee && !typedMin && !typedMax) {
      setProblem(t("nothingToApply"));
      return;
    }
    if (typedFee && !/^\d{1,13}(\.\d{1,2})?$/.test(typedFee)) {
      setProblem(t("feeInvalid"));
      return;
    }
    const days = [typedMin, typedMax];
    const daysOk =
      (!typedMin && !typedMax) ||
      (days.every(
        (day) => /^\d{1,2}$/.test(day) && +day >= LIMITS.days.min && +day <= LIMITS.days.max,
      ) &&
        +typedMin <= +typedMax);
    if (!daysOk) {
      setProblem(t("daysRange", { min: num(LIMITS.days.min), max: num(LIMITS.days.max) }));
      return;
    }

    const rows = getValues("governorates");
    const options = { shouldDirty: true } as const;
    for (const id of selected) {
      const index = rows.findIndex((row) => row.id === id);
      if (index < 0) continue;
      if (typedFee) setValue(`governorates.${index}.shippingFee`, fee.trim(), options);
      if (typedMin) {
        setValue(`governorates.${index}.deliveryDaysMin`, min.trim(), options);
        setValue(`governorates.${index}.deliveryDaysMax`, max.trim(), options);
      }
    }
    await trigger("governorates");
    toast("success", t("applied", { count: selected.length, shown: num(selected.length) }));
    onDone();
  }

  return (
    <div
      role="group"
      aria-label={t("selected", { count: selected.length, shown: num(selected.length) })}
      className="grid gap-3 rounded-md border border-accent-text bg-accent-soft p-4"
    >
      <p className="text-label text-ink">
        {t("selected", { count: selected.length, shown: num(selected.length) })}
      </p>
      <div className="flex flex-wrap items-end gap-3">
        <TextField
          label={t("sharedFee")}
          inputMode="decimal"
          value={fee}
          onChange={(event) => setFee(event.target.value)}
          className="w-36"
        />
        <TextField
          label={t("sharedDaysMin")}
          inputMode="numeric"
          value={min}
          onChange={(event) => setMin(event.target.value)}
          className="w-28"
        />
        <TextField
          label={t("sharedDaysMax")}
          inputMode="numeric"
          value={max}
          onChange={(event) => setMax(event.target.value)}
          className="w-28"
        />
        <Button variant="outline" onClick={() => void apply()}>
          {t("apply")}
        </Button>
        <Button variant="ghost" onClick={onDone}>
          {t("clearSelection")}
        </Button>
      </div>
      {problem && (
        <p role="alert" className="flex items-start gap-1.5 text-body-sm text-danger">
          <Icon name="alert" size={16} className="mt-0.5 flex-none" />
          {problem}
        </p>
      )}
    </div>
  );
}
