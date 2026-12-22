"use client";

import { Chip, Icon, Select, type SelectProps, useLocale } from "@dar-khadija/ui";
import { useTranslations } from "next-intl";
import type { Lookup } from "@/components/catalog/VariantMatrix";

/** The name in the dashboard's language, or the other one when that is empty. */
export function useLookupName() {
  const { lang } = useLocale();
  return (item: Pick<Lookup, "nameAr" | "nameEn">) =>
    (lang === "en" ? item.nameEn || item.nameAr : item.nameAr || item.nameEn) ?? "";
}

/** Active items, and an inactive one only while the product still has it. */
export const offered = (items: readonly Lookup[], chosen: readonly number[]) =>
  items.filter((item) => item.isActive || chosen.includes(item.id));

interface LookupSelectProps extends Omit<SelectProps, "options" | "value"> {
  items: readonly Lookup[];
  /** The id as text; "" is none. */
  value: string;
  /** Offers "none" first, for an optional field. */
  optional?: boolean;
}

/** One item of a lookup list, as a select. */
export function LookupSelect({ items, value, optional, ...rest }: LookupSelectProps) {
  const t = useTranslations("dashboard.catalog.editor");
  const name = useLookupName();
  const chosen = value === "" ? [] : [Number(value)];
  return (
    <Select
      {...rest}
      value={value}
      placeholder={optional ? undefined : t("choose")}
      options={[
        ...(optional ? [{ value: "", label: t("none") }] : []),
        ...offered(items, chosen).map((item) => ({ value: String(item.id), label: name(item) })),
      ]}
    />
  );
}

interface ManyProps {
  label: string;
  hint?: string;
  items: readonly Lookup[];
  value: number[];
  onChange: (value: number[]) => void;
  readOnly?: boolean;
}

/** A few items of a short list, such as occasions: each a chip that is on or off. */
export function ChipPicker({ label, hint, items, value, onChange, readOnly }: ManyProps) {
  const name = useLookupName();
  return (
    <fieldset className="grid gap-2">
      <legend className="mb-2 text-label text-ink">{label}</legend>
      <div className="flex flex-wrap gap-2">
        {offered(items, value).map((item) => (
          <Chip
            key={item.id}
            selected={value.includes(item.id)}
            disabled={readOnly}
            onClick={() =>
              onChange(
                value.includes(item.id)
                  ? value.filter((id) => id !== item.id)
                  : [...value, item.id],
              )
            }
          >
            {name(item)}
          </Chip>
        ))}
      </div>
      {hint && <p className="text-body-sm text-ink-muted">{hint}</p>}
    </fieldset>
  );
}

/** Tags, which are many: the chosen ones as chips to remove, and a list to add one more. */
export function TagPicker({ label, hint, items, value, onChange, readOnly }: ManyProps) {
  const t = useTranslations("dashboard.catalog.editor");
  const name = useLookupName();
  const byId = new Map(items.map((item) => [item.id, item]));
  const left = items.filter((item) => item.isActive && !value.includes(item.id));

  return (
    <fieldset className="grid gap-2">
      <legend className="mb-2 text-label text-ink">{label}</legend>
      <div className="flex flex-wrap items-center gap-2 rounded-sm border-[1.5px] border-line-strong bg-surface-raised p-2 has-[select:focus-visible]:outline-2 has-[select:focus-visible]:outline-focus">
        {value.map((id) => {
          const item = byId.get(id);
          const text = item ? name(item) : String(id);
          return readOnly ? (
            <Chip key={id} selected disabled>
              {text}
            </Chip>
          ) : (
            <Chip
              key={id}
              onRemove={() => onChange(value.filter((each) => each !== id))}
              removeLabel={t("removeTag", { name: text })}
            >
              {text}
            </Chip>
          );
        })}
        {!readOnly && (
          <label className="flex min-w-48 flex-1 items-center gap-2 text-ink-muted">
            <Icon name="plus" size={16} />
            <span className="sr-only">{t("addTag")}</span>
            <select
              value=""
              disabled={left.length === 0}
              onChange={(event) => {
                if (event.target.value) onChange([...value, Number(event.target.value)]);
              }}
              className="h-9 min-w-0 flex-1 bg-transparent text-body text-ink outline-none"
            >
              <option value="">{left.length === 0 ? t("noTags") : t("addTag")}</option>
              {left.map((item) => (
                <option key={item.id} value={item.id}>
                  {name(item)}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>
      {hint && <p className="text-body-sm text-ink-muted">{hint}</p>}
    </fieldset>
  );
}
