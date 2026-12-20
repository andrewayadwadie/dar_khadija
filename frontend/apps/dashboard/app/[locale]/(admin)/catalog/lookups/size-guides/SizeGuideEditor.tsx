"use client";

import { ApiError, useApi } from "@dar-khadija/api-client";
import { Button, IconButton, Modal, Select, TextArea, TextField, useLocale } from "@dar-khadija/ui";
import { useQueryClient } from "@tanstack/react-query";
import { Ruler } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { Card } from "@/components/Card";
import { FormError } from "@/components/FormError";
import { SortableList } from "@/components/SortableList";
import { useToast } from "@/components/ToastProvider";
import { useReadOnly } from "@/lib/write-access";
import { StickyBar } from "../../../settings/store/SaveBar";
import { GUIDES } from "../KindTabs";
import {
  addColumn,
  addRow,
  checkGuide,
  emptyGuide,
  type GuideErrors,
  type GuideProblem,
  type GuideValues,
  LIMITS,
  removeColumn,
  removeRow,
  type SizeGuideView,
  toGuideBody,
  toGuideValues,
} from "./size-guide-form";

const ONE = "/api/v1/admin/size-guides/{id}";

/** Something a guide can be for: a category or a product type. */
export interface Target {
  value: string;
  label: string;
  group: "category" | "type";
}

/** The API's field names, as the form shows them. */
const fieldOf: Record<string, keyof GuideErrors> = {
  categoryId: "target",
  productTypeId: "target",
  titleAr: "titleAr",
  titleEn: "titleEn",
  columns: "columns",
  rows: "rows",
  notesAr: "notesAr",
  notesEn: "notesEn",
};

export function SizeGuideEditor({
  guide,
  targets,
  taken,
  onSaved,
  onDeleted,
}: {
  guide?: SizeGuideView;
  targets: Target[];
  /** What other guides are already for: each category or type has one at most. */
  taken: string[];
  onSaved: (id: number) => void;
  onDeleted: () => void;
}) {
  const t = useTranslations("dashboard.catalog.sizeGuides");
  const tCommon = useTranslations("dashboard.common");
  const { lang, num } = useLocale();
  const readOnly = useReadOnly();
  const toast = useToast();
  const api = useApi();
  const queryClient = useQueryClient();
  const create = api.useMutation("post", GUIDES);
  const update = api.useMutation("put", ONE);
  const remove = api.useMutation("delete", ONE);
  const [start] = useState<GuideValues>(() =>
    guide
      ? toGuideValues(guide)
      : emptyGuide(
          (["size", "bust", "waist", "hips"] as const).map((key) => ({
            headerAr: t(`defaults.${key}.ar`),
            headerEn: t(`defaults.${key}.en`),
          })),
        ),
  );
  const [values, setValues] = useState(start);
  const [errors, setErrors] = useState<GuideErrors>({});
  // Problems show after the first try to save, and then follow each change.
  const [tried, setTried] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const dirty = JSON.stringify(values) !== JSON.stringify(start);
  const pending = create.isPending || update.isPending;

  function change(next: GuideValues) {
    setValues(next);
    if (tried) setErrors(checkGuide(next));
  }
  const set = (field: keyof GuideValues) => (value: string) =>
    change({ ...values, [field]: value });

  const say = (problem?: GuideProblem) =>
    !problem
      ? undefined
      : problem.key === "fromApi"
        ? problem.text
        : problem.key === "tooLong"
          ? t("errors.tooLong", { max: num(problem.max) })
          : t(`errors.${problem.key}`);

  /** The API names what it refused; the matching field says so. */
  function showRefusal(failure: unknown) {
    if (!(failure instanceof ApiError)) return;
    if (failure.code === "SIZE_GUIDE_TAKEN") return setErrors({ target: { key: "targetTaken" } });
    const found: GuideErrors = {};
    for (const [field, messages] of Object.entries(failure.errors ?? {})) {
      const mine = fieldOf[field];
      if (mine && messages[0]) found[mine] = { key: "fromApi", text: messages[0] };
    }
    if (Object.keys(found).length > 0) setErrors(found);
  }

  async function save() {
    setTried(true);
    const problems = checkGuide(values);
    setErrors(problems);
    if (Object.keys(problems).length > 0) return;
    try {
      const body = toGuideBody(values);
      const saved = guide
        ? await update.mutateAsync({ params: { path: { id: guide.id } }, body })
        : await create.mutateAsync({ body });
      toast("success", t(guide ? "saved" : "created"));
      await queryClient.invalidateQueries({ queryKey: ["get", GUIDES] });
      onSaved(saved.id);
    } catch (failure) {
      showRefusal(failure);
    }
  }

  async function erase() {
    if (!guide) return;
    try {
      await remove.mutateAsync({ params: { path: { id: guide.id } } });
      setConfirming(false);
      queryClient.setQueryData(api.queryOptions("get", GUIDES).queryKey, (list?: SizeGuideView[]) =>
        list?.filter((each) => each.id !== guide.id),
      );
      toast("success", t("deleted"));
      onDeleted();
    } catch {
      setConfirming(false);
    }
  }

  const problemText = (field: keyof GuideErrors) => say(errors[field]);

  const headerOf = (column: GuideValues["columns"][number]) =>
    (lang === "ar" ? column.headerAr : column.headerEn) || "—";
  const title = (lang === "ar" ? values.titleAr : values.titleEn) || t("untitled");

  return (
    <div className="grid grid-cols-1 gap-6">
      <FormError
        error={
          Object.keys(errors).length > 0 ? null : (create.error ?? update.error ?? remove.error)
        }
      />
      <Card
        title={t("detailsTitle")}
        action={
          guide &&
          !readOnly && (
            <Button
              variant="ghost"
              iconStart="trash"
              className="text-danger"
              onClick={() => setConfirming(true)}
            >
              {t("delete")}
            </Button>
          )
        }
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField
            label={t("titleAr")}
            lang="ar"
            dir="rtl"
            value={values.titleAr}
            onChange={(event) => set("titleAr")(event.target.value)}
            error={problemText("titleAr")}
            maxLength={LIMITS.title}
            readOnly={readOnly}
          />
          <TextField
            label={t("titleEn")}
            lang="en"
            dir="ltr"
            value={values.titleEn}
            onChange={(event) => set("titleEn")(event.target.value)}
            error={problemText("titleEn")}
            maxLength={LIMITS.title}
            readOnly={readOnly}
          />
          <Select
            label={t("target")}
            hint={t("targetHint")}
            value={values.target}
            onChange={(event) => set("target")(event.target.value)}
            error={problemText("target")}
            disabled={readOnly}
            className="sm:col-span-2"
            options={[
              { value: "", label: t("targetChoose") },
              ...targets
                .filter((target) => !taken.includes(target.value) || target.value === values.target)
                .map((target) => ({
                  value: target.value,
                  label: t(target.group === "category" ? "forCategory" : "forType", {
                    name: target.label,
                  }),
                })),
            ]}
          />
        </div>
      </Card>

      <Card title={t("tableTitle")} lead={readOnly ? undefined : t("tableLead")}>
        <TableEditor values={values} onChange={change} readOnly={readOnly} />
        {(errors.columns || errors.rows) && (
          <p role="alert" className="text-body-sm text-danger">
            {problemText("columns") ?? problemText("rows")}
          </p>
        )}
        <div className="flex flex-wrap items-center gap-3">
          {!readOnly && (
            <>
              <Button
                variant="outline"
                size="sm"
                iconStart="plus"
                disabled={values.rows.length >= LIMITS.rows}
                onClick={() => change(addRow(values))}
              >
                {t("addRow")}
              </Button>
              <Button
                variant="outline"
                size="sm"
                iconStart="plus"
                disabled={values.columns.length >= LIMITS.columns}
                onClick={() => change(addColumn(values))}
              >
                {t("addColumn")}
              </Button>
            </>
          )}
          <p className="text-body-sm text-ink-muted lg:ms-auto">{t("firstColumn")}</p>
        </div>
      </Card>

      <Card title={t("notesTitle")}>
        <div className="grid gap-4 sm:grid-cols-2">
          <TextArea
            label={t("notesAr")}
            lang="ar"
            dir="rtl"
            rows={3}
            value={values.notesAr}
            onChange={(event) => set("notesAr")(event.target.value)}
            error={problemText("notesAr")}
            maxLength={LIMITS.notes}
            readOnly={readOnly}
          />
          <TextArea
            label={t("notesEn")}
            lang="en"
            dir="ltr"
            rows={3}
            value={values.notesEn}
            onChange={(event) => set("notesEn")(event.target.value)}
            error={problemText("notesEn")}
            maxLength={LIMITS.notes}
            readOnly={readOnly}
          />
        </div>
      </Card>

      <section aria-labelledby="guide-preview" className="grid grid-cols-1 gap-2">
        <h2 id="guide-preview" className="text-body-sm text-ink-muted">
          {t("preview")}
        </h2>
        <div className="relative overflow-x-auto rounded-lg border border-line bg-surface-raised">
          <table className="w-full text-body-sm">
            <caption className="px-5 py-3 text-start">
              <span className="flex items-center gap-2 text-label text-ink-heading">
                <Ruler aria-hidden size={18} />
                {title}
              </span>
            </caption>
            <thead className="bg-surface-sunken text-ink-heading">
              <tr>
                {values.columns.map((column, at) => (
                  <th key={at} scope="col" className="px-5 py-3 text-start font-semibold">
                    {headerOf(column)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {values.rows.map((row) => (
                <tr key={row.id}>
                  {row.cells.map((cell, at) => (
                    <td key={at} className="px-5 py-3 text-ink">
                      {at === 0 ? <bdi dir="ltr">{cell}</bdi> : cell}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
          {(lang === "ar" ? values.notesAr : values.notesEn).trim() && (
            <p className="border-t border-line px-5 py-3 text-body-sm text-ink-muted">
              {lang === "ar" ? values.notesAr : values.notesEn}
            </p>
          )}
        </div>
      </section>

      {!readOnly && (dirty || !guide) && (
        <StickyBar
          dot="unsaved"
          text={guide ? t("unsaved") : t("newUnsaved")}
          detail={guide ? undefined : t("newDetail")}
        >
          {guide && (
            <Button
              variant="ghost"
              disabled={pending}
              onClick={() => {
                setValues(start);
                setErrors({});
                setTried(false);
              }}
            >
              {t("discard")}
            </Button>
          )}
          <Button onClick={save} loading={pending}>
            {guide ? t("save") : t("create")}
          </Button>
        </StickyBar>
      )}

      {guide && (
        <Modal
          open={confirming}
          onClose={() => setConfirming(false)}
          title={t("confirmTitle", { name: lang === "ar" ? guide.titleAr : guide.titleEn })}
          footer={
            <>
              <Button loading={remove.isPending} onClick={erase}>
                {t("delete")}
              </Button>
              <Button variant="ghost" onClick={() => setConfirming(false)}>
                {tCommon("cancel")}
              </Button>
            </>
          }
        >
          <p className="text-body text-ink">{t("confirmLead")}</p>
        </Modal>
      )}
    </div>
  );
}

/** Column headers in both languages above the rows; rows are dragged by their handle. */
function TableEditor({
  values,
  onChange,
  readOnly,
}: {
  values: GuideValues;
  onChange: (values: GuideValues) => void;
  readOnly: boolean;
}) {
  const t = useTranslations("dashboard.catalog.sizeGuides");
  const { lang, num } = useLocale();
  const width = `repeat(${values.columns.length}, minmax(7rem, 1fr))`;
  const headerOf = (at: number) => {
    const column = values.columns[at];
    return (column && (lang === "ar" ? column.headerAr : column.headerEn)) || num(at + 1);
  };

  function setHeader(at: number, field: "headerAr" | "headerEn", text: string) {
    onChange({
      ...values,
      columns: values.columns.map((column, index) =>
        index === at ? { ...column, [field]: text } : column,
      ),
    });
  }

  function setCell(id: number, at: number, text: string) {
    onChange({
      ...values,
      rows: values.rows.map((row) =>
        row.id === id
          ? { ...row, cells: row.cells.map((cell, index) => (index === at ? text : cell)) }
          : row,
      ),
    });
  }

  return (
    <div className="relative overflow-x-auto rounded-lg border border-line">
      <div className="min-w-max">
        <div className="flex items-start gap-2 border-b border-line bg-surface-sunken px-2 py-3">
          {/* Where the rows have their handle. */}
          {!readOnly && <span className="size-11 flex-none" />}
          <div className="grid flex-1 gap-3" style={{ gridTemplateColumns: width }}>
            {values.columns.map((column, at) => (
              <div key={at} className="grid gap-2">
                <div className="flex items-center gap-1">
                  <TextField
                    aria-label={t("headerAr", { n: num(at + 1) })}
                    lang="ar"
                    dir="rtl"
                    value={column.headerAr}
                    onChange={(event) => setHeader(at, "headerAr", event.target.value)}
                    maxLength={LIMITS.text}
                    readOnly={readOnly}
                    className="flex-1"
                  />
                  {!readOnly && values.columns.length > 1 && (
                    <IconButton
                      icon="close"
                      variant="quiet"
                      label={t("removeColumn", { name: headerOf(at) })}
                      onClick={() => onChange(removeColumn(values, at))}
                    />
                  )}
                </div>
                <TextField
                  aria-label={t("headerEn", { n: num(at + 1) })}
                  lang="en"
                  dir="ltr"
                  value={column.headerEn}
                  onChange={(event) => setHeader(at, "headerEn", event.target.value)}
                  maxLength={LIMITS.text}
                  readOnly={readOnly}
                />
              </div>
            ))}
          </div>
          {!readOnly && <span className="size-11 flex-none" />}
        </div>
        <SortableList
          items={values.rows}
          look="lines"
          label={t("rowsLabel")}
          nameOf={(row) => row.cells[0] || t("rowName", { n: num(values.rows.indexOf(row) + 1) })}
          onReorder={(rows) => onChange({ ...values, rows })}
          disabled={readOnly}
        >
          {(row) => {
            const name = row.cells[0] || t("rowName", { n: num(values.rows.indexOf(row) + 1) });
            return (
              <div className="flex items-center gap-2 pe-2">
                <div className="grid flex-1 gap-3" style={{ gridTemplateColumns: width }}>
                  {row.cells.map((cell, at) => (
                    <TextField
                      key={at}
                      aria-label={t("cell", { row: name, column: headerOf(at) })}
                      dir={at === 0 ? "ltr" : undefined}
                      value={cell}
                      onChange={(event) => setCell(row.id, at, event.target.value)}
                      maxLength={LIMITS.text}
                      readOnly={readOnly}
                    />
                  ))}
                </div>
                {!readOnly && (
                  <IconButton
                    icon="trash"
                    label={t("removeRow", { name })}
                    disabled={values.rows.length <= 1}
                    onClick={() => onChange(removeRow(values, row.id))}
                    className="text-danger"
                  />
                )}
              </div>
            );
          }}
        </SortableList>
      </div>
    </div>
  );
}
