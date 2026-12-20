"use client";

import type { components } from "@dar-khadija/api-client";
import { Badge, Button, Chip, cx, Icon, Select, Switch, useLocale } from "@dar-khadija/ui";
import { useTranslations } from "next-intl";
import Link from "next/link";
import { useId, useRef, useState } from "react";

export type Lookup = components["schemas"]["LookupView"];
type SizeGroup = NonNullable<Lookup["group"]>;

export interface MatrixRow {
  colorId: number | null;
  sizeId: number | null;
  sku: string;
  stockQuantity: number;
  isActive: boolean;
}

/** What PUT /products/{id}/variants takes, apart from the row version. */
export interface MatrixValue {
  colorIds: number[];
  sizeIds: number[];
  rows: MatrixRow[];
}

const groups: SizeGroup[] = ["Clothing", "Shoes", "Bags", "OneSize"];
const keyOf = (row: Pick<MatrixRow, "colorId" | "sizeId">) => `${row.colorId}:${row.sizeId}`;
const fresh = (colorId: number | null, sizeId: number | null): MatrixRow => ({
  colorId,
  sizeId,
  sku: "",
  stockQuantity: 0,
  isActive: true,
});

/**
 * One row for each chosen colour and size, colour by colour, or the one row without either: what the API
 * asks for. A row that stays keeps what it had; `remembered` gives back rows taken off a moment ago.
 */
export function rowsFor(
  colorIds: readonly number[],
  sizeIds: readonly number[],
  rows: readonly MatrixRow[],
  remembered: ReadonlyMap<string, MatrixRow> = new Map(),
): MatrixRow[] {
  const had = new Map(rows.map((row) => [keyOf(row), row]));
  const colors = colorIds.length > 0 ? colorIds : [null];
  const sizes = sizeIds.length > 0 ? sizeIds : [null];
  return colors.flatMap((colorId) =>
    sizes.map((sizeId) => {
      const key = keyOf({ colorId, sizeId });
      return had.get(key) ?? remembered.get(key) ?? fresh(colorId, sizeId);
    }),
  );
}

/** In the order of the lookup lists, as the storefront shows them. */
const inOrder = (ids: number[], items: readonly Lookup[]) =>
  [...ids].sort(
    (a, b) =>
      (items.find((item) => item.id === a)?.displayOrder ?? 0) -
      (items.find((item) => item.id === b)?.displayOrder ?? 0),
  );

export interface VariantMatrixProps {
  value: MatrixValue;
  onChange: (value: MatrixValue) => void;
  /** Every colour and size, the inactive ones too: those stay offered on a product that has them. */
  colors: readonly Lookup[];
  sizes: readonly Lookup[];
  /** A quantity under this is shown as low. */
  lowStockThreshold: number;
  /** The product's stock page, once it exists. */
  historyHref?: string;
  error?: string;
  readOnly?: boolean;
}

/** Colours and sizes to pick, and the grid of their pairs with the stock of each. */
export function VariantMatrix({
  value,
  onChange,
  colors,
  sizes,
  lowStockThreshold,
  historyHref,
  error,
  readOnly,
}: VariantMatrixProps) {
  const t = useTranslations("dashboard.catalog.variants");
  const { num, lang } = useLocale();
  const id = useId();
  /** Rows she took off by unpicking, in case she picks them again. */
  const removed = useRef(new Map<string, MatrixRow>());
  const [group, setGroup] = useState<SizeGroup>(
    () => sizes.find((size) => value.sizeIds.includes(size.id))?.group ?? "Clothing",
  );
  const [all, setAll] = useState("");

  const colorById = new Map(colors.map((color) => [color.id, color]));
  const sizeById = new Map(sizes.map((size) => [size.id, size]));
  const offered = (items: readonly Lookup[], chosen: number[]) =>
    items.filter((item) => item.isActive || chosen.includes(item.id));
  const shownColors = offered(colors, value.colorIds);
  const shownSizes = offered(sizes, value.sizeIds).filter((size) => size.group === group);

  function pick(colorIds: number[], sizeIds: number[]) {
    const rows = rowsFor(colorIds, sizeIds, value.rows, removed.current);
    const kept = new Set(rows.map(keyOf));
    for (const row of value.rows) if (!kept.has(keyOf(row))) removed.current.set(keyOf(row), row);
    onChange({ colorIds, sizeIds, rows });
  }
  const toggle = (ids: number[], id: number, items: readonly Lookup[]) =>
    inOrder(ids.includes(id) ? ids.filter((each) => each !== id) : [...ids, id], items);

  function change(at: number, patch: Partial<MatrixRow>) {
    onChange({
      ...value,
      rows: value.rows.map((row, index) => (index === at ? { ...row, ...patch } : row)),
    });
  }

  const nameOf = (row: MatrixRow) =>
    [row.colorId, row.sizeId].every((each) => each === null)
      ? t("everything")
      : [
          row.colorId === null ? null : name(colorById.get(row.colorId)),
          row.sizeId === null
            ? null
            : (sizeById.get(row.sizeId)?.code ?? name(sizeById.get(row.sizeId))),
        ]
          .filter(Boolean)
          .join(" · ");
  function name(item: Lookup | undefined) {
    if (!item) return "";
    return (lang === "en" ? item.nameEn : item.nameAr) ?? item.nameAr ?? item.nameEn ?? "";
  }

  const count = (n: number) => t("count", { count: n, n: num(n) });
  const pieces = value.rows.reduce((sum, row) => sum + row.stockQuantity, 0);
  const setAllTo = Number.parseInt(all, 10);

  return (
    <div className="grid grid-cols-1 gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Badge tone="success">
          {t("formula", {
            colors: num(Math.max(1, value.colorIds.length)),
            sizes: num(Math.max(1, value.sizeIds.length)),
            total: count(value.rows.length),
          })}
        </Badge>
        {historyHref && (
          <Link
            href={historyHref}
            className="text-label text-accent-text underline underline-offset-4"
          >
            {t("history")}
          </Link>
        )}
      </div>

      <fieldset className="grid gap-2">
        <legend className="mb-2 text-label text-ink">{t("colors")}</legend>
        {shownColors.length === 0 ? (
          <p className="text-body-sm text-ink-muted">{t("noColors")}</p>
        ) : (
          <div className="flex flex-wrap gap-2">
            {shownColors.map((color) => (
              <Chip
                key={color.id}
                selected={value.colorIds.includes(color.id)}
                disabled={readOnly}
                onClick={() => pick(toggle(value.colorIds, color.id, colors), value.sizeIds)}
              >
                <span
                  aria-hidden
                  className="size-5 rounded-full border border-line"
                  style={{ backgroundColor: color.hex ?? undefined }}
                />
                {name(color)}
              </Chip>
            ))}
          </div>
        )}
      </fieldset>

      <fieldset className="grid gap-2">
        <legend className="mb-2 text-label text-ink">{t("sizes")}</legend>
        <div className="flex flex-wrap items-center gap-2">
          {shownSizes.length === 0 && <p className="text-body-sm text-ink-muted">{t("noSizes")}</p>}
          {shownSizes.map((size) => (
            <Chip
              key={size.id}
              selected={value.sizeIds.includes(size.id)}
              disabled={readOnly}
              onClick={() => pick(value.colorIds, toggle(value.sizeIds, size.id, sizes))}
            >
              <span dir="ltr">{size.code ?? name(size)}</span>
            </Chip>
          ))}
          <Select
            label={t("sizeGroup")}
            className="w-40 [&_label]:sr-only"
            value={group}
            onChange={(event) => setGroup(event.target.value as SizeGroup)}
            options={groups.map((each) => ({ value: each, label: t(`groups.${each}`) }))}
          />
        </div>
      </fieldset>

      <div className="flex flex-wrap items-end justify-between gap-3">
        {!readOnly && (
          <div className="flex flex-wrap items-center gap-2">
            <label htmlFor={`${id}-all`} className="text-label text-ink">
              {t("setAll")}
            </label>
            <input
              id={`${id}-all`}
              type="number"
              inputMode="numeric"
              min={0}
              value={all}
              onChange={(event) => setAll(event.target.value)}
              className="h-11 w-20 rounded-md border-[1.5px] border-line-strong bg-surface-raised px-3 text-center text-ink tabular-nums"
            />
            <Button
              variant="outline"
              size="sm"
              disabled={!(setAllTo >= 0)}
              onClick={() =>
                onChange({
                  ...value,
                  rows: value.rows.map((row) => ({ ...row, stockQuantity: setAllTo })),
                })
              }
            >
              {t("apply")}
            </Button>
          </div>
        )}
        <p className="text-body-sm text-ink-muted">
          {t("total", {
            pieces: t("pieces", { count: pieces, n: num(pieces) }),
            variants: count(value.rows.length),
          })}
        </p>
      </div>

      {value.colorIds.length === 0 && value.sizeIds.length === 0 && (
        <p className="text-body-sm text-ink-muted">{t("single")}</p>
      )}

      <div className="relative overflow-x-auto rounded-lg border border-line">
        <table aria-label={t("rowsLabel")} className="w-full min-w-160 text-label text-ink">
          <thead className="bg-surface-sunken text-body-sm text-ink-muted">
            <tr>
              {(["color", "size", "quantity", "sku", "active"] as const).map((column) => (
                <th key={column} scope="col" className="px-4 py-3 text-start font-medium">
                  {t(`columns.${column}`)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {value.rows.map((row, at) => {
              const color = row.colorId === null ? undefined : colorById.get(row.colorId);
              const size = row.sizeId === null ? undefined : sizeById.get(row.sizeId);
              const label = nameOf(row);
              return (
                <tr key={keyOf(row)} className={cx(!row.isActive && "text-ink-muted")}>
                  <td className="px-4 py-2.5">
                    {color ? (
                      <span className="inline-flex items-center gap-2">
                        <span
                          aria-hidden
                          className="size-4 rounded-full border border-line"
                          style={{ backgroundColor: color.hex ?? undefined }}
                        />
                        {name(color)}
                      </span>
                    ) : (
                      <span aria-hidden>—</span>
                    )}
                  </td>
                  <td className="px-4 py-2.5 font-semibold">
                    {size ? (
                      <span dir="ltr">{size.code ?? name(size)}</span>
                    ) : (
                      <span aria-hidden>—</span>
                    )}
                  </td>
                  <td className="px-4 py-2.5">
                    <div className="flex items-center gap-2">
                      <Stepper
                        label={label}
                        value={row.stockQuantity}
                        tone={
                          row.stockQuantity === 0
                            ? "out"
                            : row.stockQuantity < lowStockThreshold
                              ? "low"
                              : null
                        }
                        readOnly={readOnly}
                        onChange={(stockQuantity) => change(at, { stockQuantity })}
                      />
                      {row.stockQuantity === 0 ? (
                        <Badge tone="danger">{t("out")}</Badge>
                      ) : row.stockQuantity < lowStockThreshold ? (
                        <Badge tone="warning">{t("low")}</Badge>
                      ) : null}
                    </div>
                  </td>
                  <td className="px-4 py-2.5">
                    <input
                      aria-label={`${t("skuOf")} ${label}`}
                      dir="ltr"
                      value={row.sku}
                      readOnly={readOnly}
                      maxLength={64}
                      placeholder={readOnly ? undefined : "DK-…"}
                      onChange={(event) => change(at, { sku: event.target.value })}
                      className="h-10 w-44 rounded-md border-[1.5px] border-line-strong bg-surface-raised px-3 text-ink"
                    />
                  </td>
                  <td className="px-4 py-2.5">
                    <Switch
                      label={<span className="sr-only">{`${t("activeOf")} ${label}`}</span>}
                      checked={row.isActive}
                      disabled={readOnly}
                      onChange={(event) => change(at, { isActive: event.target.checked })}
                      className="justify-start"
                    />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {error && (
        <p role="alert" className="text-body-sm text-danger">
          {error}
        </p>
      )}
      <p className="flex items-start gap-2 text-body-sm text-ink-muted">
        <Icon name="info" size={16} className="mt-0.5 flex-none" />
        {t("note")}
      </p>
    </div>
  );
}

interface StepperProps {
  label: string;
  value: number;
  tone: "low" | "out" | null;
  readOnly?: boolean;
  onChange: (value: number) => void;
}

/** − and + around a number that can also be typed: stock can be in the hundreds. */
function Stepper({ label, value, tone, readOnly, onChange }: StepperProps) {
  const t = useTranslations("dashboard.catalog.variants");
  const step = (by: 1 | -1) => (
    <button
      type="button"
      aria-label={`${t(by > 0 ? "increase" : "decrease")} ${label}`}
      disabled={readOnly || (by < 0 && value <= 0)}
      onClick={() => onChange(Math.max(0, value + by))}
      className="grid size-9 place-items-center rounded-pill text-ink enabled:hover:bg-surface-sunken disabled:cursor-not-allowed disabled:text-ink-subtle disabled:opacity-60"
    >
      <Icon name={by > 0 ? "plus" : "minus"} size={16} />
    </button>
  );

  return (
    <div
      className={cx(
        "inline-flex h-10 items-center rounded-pill border-[1.5px] bg-surface-raised",
        tone === "out" ? "border-danger" : tone === "low" ? "border-warning" : "border-line-strong",
      )}
    >
      {step(-1)}
      <input
        type="number"
        inputMode="numeric"
        min={0}
        aria-label={`${t("quantityOf")} ${label}`}
        value={value}
        readOnly={readOnly}
        onChange={(event) => {
          const next = Number.parseInt(event.target.value, 10);
          onChange(Number.isNaN(next) ? 0 : Math.max(0, next));
        }}
        className="w-12 appearance-none bg-transparent text-center font-semibold text-ink tabular-nums [&::-webkit-inner-spin-button]:appearance-none"
      />
      {step(1)}
    </div>
  );
}
