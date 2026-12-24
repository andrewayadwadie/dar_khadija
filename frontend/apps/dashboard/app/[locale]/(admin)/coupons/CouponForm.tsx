"use client";

import { useApi } from "@dar-khadija/api-client";
import { Alert, Button, Checkbox, Switch, TextArea, TextField, useLocale } from "@dar-khadija/ui";
import { zodResolver } from "@hookform/resolvers/zod";
import { useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { type ReactNode, useState } from "react";
import { flushSync } from "react-dom";
import { Controller, useWatch } from "react-hook-form";
import { BilingualFields, type ContentLanguage } from "@/components/BilingualFields";
import { Card } from "@/components/Card";
import { Choices } from "@/components/Choices";
import { CopyButton } from "@/components/CopyButton";
import { FormError } from "@/components/FormError";
import { PageHeader } from "@/components/PageHeader";
import { CategoryPicker } from "@/components/pickers/CategoryPicker";
import { CustomerPicker } from "@/components/pickers/CustomerPicker";
import { ProductPicker } from "@/components/pickers/ProductPicker";
import { useToast } from "@/components/ToastProvider";
import { mergeFields, useSettingsForm } from "@/lib/use-settings-form";
import { useProductName } from "../catalog/products/products";
import { Conflict } from "../settings/store/Conflict";
import { SaveBar, StickyBar } from "../settings/store/SaveBar";
import { CodeField } from "./CodeField";
import { CouponStatusBadge } from "./columns";
import {
  canExclude,
  cleanCode,
  codesKinds,
  couponSchema,
  couponScopes,
  couponTypes,
  type CouponValues,
  type CouponView,
  emptyCoupon,
  fieldOf,
  hasMaximum,
  hasValue,
  isBatch,
  MAX,
  toBody,
  toCopy,
  toTerms,
  toValues,
} from "./coupon-form";
import { COUPON, COUPONS, useRefreshCoupons } from "./coupons";
import { CouponSummary } from "./CouponSummary";
import { useCouponDifferences } from "./use-coupon-differences";

const pair = "grid gap-x-6 gap-y-5 md:grid-cols-2";

export interface CouponFormProps {
  /** The coupon to change. Without one it is a new coupon. */
  saved?: CouponView;
  /** A new coupon starts with the rules of this one. */
  copyOf?: CouponView;
}

/**
 * A coupon: its code, what it gives, and when, for what and for whom it works. Once an order has it, its code
 * and type are fixed; an archived one can only be read.
 */
export function CouponForm({ saved, copyOf }: CouponFormProps) {
  const t = useTranslations("dashboard.coupons");
  const tErrors = useTranslations("dashboard.coupons.errors");
  const tStore = useTranslations("dashboard.store");
  const { lang, num } = useLocale();
  const router = useRouter();
  const toast = useToast();
  const api = useApi();
  const queryClient = useQueryClient();
  const refresh = useRefreshCoupons();
  const productName = useProductName();
  const differences = useCouponDifferences();
  const create = api.useMutation("post", COUPONS);
  const update = api.useMutation("put", COUPON);
  const [language, setLanguage] = useState<ContentLanguage>("ar");
  /** A new coupon starts when she opened the form, until she says otherwise. */
  const [opened] = useState(() => new Date());

  const list = `/${lang}/coupons`;
  const params = { path: { id: saved?.id ?? 0 } };
  const isArchived = saved?.status === "Archived";
  const isUsed = saved?.isUsed ?? false;

  const settings = useSettingsForm<CouponValues, CouponView | null, string>({
    saved: saved ?? null,
    versionOf: (coupon) => coupon?.version ?? "",
    toValues: (coupon) => (!coupon && copyOf ? toCopy(copyOf, opened) : toValues(coupon, opened)),
    resolver: zodResolver(couponSchema(tErrors, num)),
    save: (values, version) =>
      saved
        ? update.mutateAsync({ params, body: { ...toTerms(values), version } })
        : create.mutateAsync({ body: toBody(values) }),
    loadLatest: () =>
      queryClient.fetchQuery({ ...api.queryOptions("get", COUPON, { params }), staleTime: 0 }),
    merge: mergeFields,
    fieldOf,
    messageOf: (code) =>
      code === "COUPON_CODE_TAKEN"
        ? tErrors("codeTaken")
        : code === "COUPON_LIMIT_BELOW_USES"
          ? tErrors("belowUses")
          : undefined,
    onMistakes: show,
    onSaved(coupon) {
      void refresh();
      if (!coupon) return;
      if (saved) return toast("success", t("form.saved", { name: coupon.name }));
      if (coupon.code !== null) {
        toast("success", t("form.created", { code: coupon.code }));
        return router.push(list);
      }
      // The codes of a batch, and the file with them, are in its report.
      const { codesCount } = coupon;
      toast("success", t("form.createdMany", { count: codesCount, shown: num(codesCount) }));
      router.push(`${list}/${coupon.id}/report`);
    },
  });
  const { form, error, errorCount, isSaving, isDirty, conflict } = settings;
  const { errors } = form.formState;
  const values = useWatch({ control: form.control }) as CouponValues;

  /** Puts her in the first of these fields, on the tab of its language. */
  function show(fields: string[]) {
    const order = Object.keys(emptyCoupon(opened)) as (keyof CouponValues)[];
    const first = order.find((field) => fields.includes(field));
    if (!first) return;
    const suffix = /^(?:title|description)(Ar|En)$/.exec(first)?.[1];
    if (suffix) flushSync(() => setLanguage(suffix === "Ar" ? "ar" : "en"));
    form.setFocus(first);
  }

  type TextName = {
    [Name in keyof CouponValues]: CouponValues[Name] extends string ? Name : never;
  }[keyof CouponValues];
  const text = (field: TextName, deps?: TextName[]) => ({
    ...form.register(field, { deps }),
    error: errors[field]?.message,
    readOnly: isArchived,
    autoComplete: "off",
  });
  const number = (field: TextName) => ({
    ...text(field),
    inputMode: "numeric" as const,
    dir: "ltr" as const,
  });

  const missing = (own: "Ar" | "En", other: "Ar" | "En") =>
    (["title", "description"] as const)
      .filter((stem) => !values[`${stem}${own}`].trim() && values[`${stem}${other}`].trim())
      .map((stem) => `${stem}${own}`);

  const title = saved?.name ?? t("new");
  const deleted = saved && [
    ...saved.categories
      .filter(({ isDeleted }) => isDeleted)
      .map(({ nameAr, nameEn }) => (lang === "en" ? nameEn : nameAr)),
    ...saved.products.filter(({ isDeleted }) => isDeleted).map(productName),
  ];

  return (
    <form noValidate onSubmit={settings.submit} className="grid grid-cols-1 gap-6">
      <PageHeader
        title={title}
        lead={
          saved
            ? undefined
            : copyOf
              ? t(copyOf.code === null ? "form.copyManyLead" : "form.copyLead", {
                  name: copyOf.name,
                })
              : t("form.newLead")
        }
        breadcrumbs={[{ label: t("title"), href: list }, { label: title }]}
      />
      {saved && (
        <div className="-mt-3 flex flex-wrap items-center justify-between gap-3">
          <CouponStatusBadge status={saved.status} />
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="outline" href={`${list}/${saved.id}/report`}>
              {t("reportLink")}
            </Button>
            <Button variant="outline" href={`${list}/new?from=${saved.id}`}>
              {t("duplicate")}
            </Button>
          </div>
        </div>
      )}
      {isArchived ? (
        <Alert tone="info" title={t("form.archivedTitle")}>
          {t("form.archivedText")}
        </Alert>
      ) : (
        isUsed && <Alert tone="info">{t("form.used")}</Alert>
      )}
      {!isArchived && deleted && deleted.length > 0 && (
        <Alert tone="warning" title={t("form.deletedTitle")}>
          {t("form.deletedText", { names: deleted.join(lang === "ar" ? "، " : ", ") })}
        </Alert>
      )}
      {conflict && (
        <Conflict
          savedAt={null}
          savedBy={null}
          differences={differences(form.getValues(), toValues(conflict, opened))}
          onTakeLatest={settings.takeLatest}
          onApplyMine={settings.applyMine}
        />
      )}
      {errorCount > 0 && (
        <Alert tone="danger" title={tStore("errors.title")}>
          {tStore("errors.lead", { count: errorCount })}
        </Alert>
      )}
      <FormError error={error} />

      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="grid min-w-0 grid-cols-1 gap-6">
          <Card title={t(isBatch(values) ? "form.codes" : "form.code")} lead={t("form.codeLead")}>
            {!saved && (
              <Controller
                control={form.control}
                name="codes"
                render={({ field }) => (
                  <Choices
                    label={t("form.codes")}
                    hideLabel
                    look="chips"
                    options={codesKinds.map((kind) => ({
                      value: kind,
                      label: t(`form.codesKinds.${kind}`),
                    }))}
                    value={field.value}
                    onChange={(kind) => {
                      field.onChange(kind);
                      form.clearErrors(["code", "codePrefix", "codesCount", "usageLimit"]);
                    }}
                  />
                )}
              />
            )}
            {isBatch(values) ? (
              saved ? (
                <div className={pair}>
                  <Fixed label={t("form.codePrefix")} note={t("form.codesFixed")}>
                    <bdi dir="ltr">{saved.codePrefix}</bdi>
                  </Fixed>
                  <Fixed label={t("form.codesCount")}>{num(saved.codesCount)}</Fixed>
                </div>
              ) : (
                <div className={pair}>
                  <TextField
                    {...text("codePrefix")}
                    onBlur={() =>
                      form.setValue("codePrefix", cleanCode(form.getValues("codePrefix")))
                    }
                    label={t("form.codePrefix")}
                    hint={t("form.codePrefixHint")}
                    dir="ltr"
                    autoCapitalize="characters"
                    spellCheck={false}
                  />
                  <TextField
                    {...number("codesCount")}
                    label={t("form.codesCount")}
                    hint={t("form.codesCountHint")}
                  />
                </div>
              )
            ) : saved && (isUsed || isArchived) ? (
              <Fixed label={t("form.code")}>
                <span className="flex items-center gap-2">
                  <bdi dir="ltr" className="font-semibold">
                    {saved.code}
                  </bdi>
                  {saved.code && (
                    <CopyButton
                      text={saved.code}
                      label={t("copyCode", { code: saved.code })}
                      iconOnly
                    />
                  )}
                </span>
              </Fixed>
            ) : (
              <CodeField
                {...text("code")}
                onBlur={() => form.setValue("code", cleanCode(form.getValues("code")))}
                onGenerate={(code) =>
                  form.setValue("code", code, { shouldDirty: true, shouldValidate: true })
                }
              />
            )}
            <TextField
              {...text("name")}
              label={t("form.name")}
              hint={t("form.nameHint")}
              maxLength={MAX.name}
            />
            <div className="grid gap-4 border-t border-line pt-5">
              <div className="grid gap-0.5">
                <h3 className="text-title text-ink">{t("form.publicText")}</h3>
                <p className="text-body-sm text-ink-muted">{t("form.publicTextLead")}</p>
              </div>
              <BilingualFields
                label={t("form.publicText")}
                missing={{ ar: missing("Ar", "En"), en: missing("En", "Ar") }}
                language={language}
                onLanguageChange={setLanguage}
              >
                {(open, field) => {
                  const [own, other] =
                    open === "ar" ? (["Ar", "En"] as const) : (["En", "Ar"] as const);
                  return (
                    <>
                      <TextField
                        key={`title${own}`}
                        {...text(`title${own}`, [`title${other}`])}
                        {...field}
                        label={t("form.titleText")}
                        maxLength={MAX.title}
                      />
                      <TextArea
                        key={`description${own}`}
                        {...text(`description${own}`, [`description${other}`])}
                        {...field}
                        label={t("form.description")}
                        hint={tStore("counter", {
                          count: num(values[`description${own}`].trim().length),
                          max: num(MAX.description),
                        })}
                        rows={2}
                      />
                    </>
                  );
                }}
              </BilingualFields>
            </div>
          </Card>

          <Card title={t("form.discount")}>
            {isUsed || isArchived ? (
              <Fixed label={t("form.type")}>{t(`types.${values.type}`)}</Fixed>
            ) : (
              <Controller
                control={form.control}
                name="type"
                render={({ field }) => (
                  <Choices
                    label={t("form.type")}
                    look="chips"
                    options={couponTypes.map((type) => ({
                      value: type,
                      label: t(`types.${type}`),
                    }))}
                    value={field.value}
                    onChange={(type) => {
                      field.onChange(type);
                      // A mistake in a percentage is not one in pounds.
                      form.clearErrors(["value", "maxDiscount"]);
                    }}
                  />
                )}
              />
            )}
            {hasValue(values) ? (
              <div className={pair}>
                <TextField
                  {...number("value")}
                  label={t(values.type === "Percentage" ? "form.percentage" : "form.amount")}
                />
                {hasMaximum(values) && (
                  <TextField
                    {...number("maxDiscount")}
                    label={t("form.maxDiscount")}
                    hint={t("form.maxDiscountHint")}
                  />
                )}
              </div>
            ) : (
              <p className="text-body text-ink-muted">{t("form.freeShippingNote")}</p>
            )}
          </Card>

          <Card title={t("form.conditions")}>
            <div className={pair}>
              <TextField
                {...number("minSubtotal")}
                label={t("form.minSubtotal")}
                hint={t("form.minSubtotalHint")}
              />
              <TextField {...number("minItems")} label={t("form.minItems")} />
            </div>
            <Checkbox
              {...form.register("firstOrderOnly")}
              disabled={isArchived}
              label={t("form.firstOrderOnly")}
              description={t("form.firstOrderOnlyHint")}
            />
            <Checkbox
              {...form.register("excludeSaleItems")}
              disabled={isArchived}
              label={t("form.excludeSaleItems")}
              description={t("form.excludeSaleItemsHint")}
            />
          </Card>

          <Card title={t("form.products")}>
            {isArchived ? (
              <Fixed label={t("form.scope")}>{t(`scopes.${values.scope}`)}</Fixed>
            ) : (
              <Controller
                control={form.control}
                name="scope"
                render={({ field }) => (
                  <Choices
                    label={t("form.scope")}
                    look="chips"
                    options={couponScopes.map((scope) => ({
                      value: scope,
                      label: t(`scopes.${scope}`),
                    }))}
                    value={field.value}
                    onChange={(scope) => {
                      field.onChange(scope);
                      form.clearErrors(["categoryIds", "products", "excludedProducts"]);
                    }}
                  />
                )}
              />
            )}
            {values.scope === "Categories" && (
              <Controller
                control={form.control}
                name="categoryIds"
                render={({ field, fieldState }) => (
                  <CategoryPicker
                    ref={field.ref}
                    label={t("form.chosenCategories")}
                    hint={t("form.chosenCategoriesHint")}
                    error={fieldState.error?.message}
                    value={field.value}
                    onChange={field.onChange}
                    disabled={isArchived}
                  />
                )}
              />
            )}
            {(["products", "excludedProducts"] as const)
              .filter((name) => (name === "products") !== canExclude(values))
              .map((name) => (
                <Controller
                  key={name}
                  control={form.control}
                  name={name}
                  render={({ field, fieldState }) => (
                    <ProductPicker
                      ref={field.ref}
                      label={t(
                        name === "products" ? "form.chosenProducts" : "form.excludedProducts",
                      )}
                      max={MAX.products}
                      disabled={isArchived}
                      error={fieldState.error?.message}
                      value={field.value}
                      onChange={field.onChange}
                    />
                  )}
                />
              ))}
          </Card>

          <Card title={t("form.customers")}>
            {isArchived ? (
              <Fixed label={t("form.audience")}>
                {t(`form.audiences.${values.onlyChosenCustomers ? "Chosen" : "All"}`)}
              </Fixed>
            ) : (
              <Controller
                control={form.control}
                name="onlyChosenCustomers"
                render={({ field }) => (
                  <Choices
                    label={t("form.audience")}
                    look="chips"
                    options={(["All", "Chosen"] as const).map((audience) => ({
                      value: audience,
                      label: t(`form.audiences.${audience}`),
                    }))}
                    value={field.value ? "Chosen" : "All"}
                    onChange={(audience) => {
                      field.onChange(audience === "Chosen");
                      form.clearErrors("customers");
                    }}
                  />
                )}
              />
            )}
            {values.onlyChosenCustomers && (
              <Controller
                control={form.control}
                name="customers"
                render={({ field, fieldState }) => (
                  <CustomerPicker
                    ref={field.ref}
                    label={t("form.chosenCustomers")}
                    max={MAX.customers}
                    error={fieldState.error?.message}
                    value={field.value}
                    onChange={field.onChange}
                    disabled={isArchived}
                  />
                )}
              />
            )}
          </Card>

          <Card title={t("form.dates")}>
            <div className={pair}>
              <TextField
                {...text("startsAt", ["endsAt"])}
                type="datetime-local"
                label={t("form.startsAt")}
                hint={t("form.datesHint")}
              />
              <TextField
                {...text("endsAt")}
                type="datetime-local"
                label={t("form.endsAt")}
                hint={t("form.datesHint")}
              />
              {!isBatch(values) && (
                <TextField
                  {...number("usageLimit")}
                  label={t("form.usageLimit")}
                  hint={t("form.usageLimitHint")}
                />
              )}
              <TextField
                {...number("perCustomerLimit")}
                label={t("form.perCustomerLimit")}
                hint={t("form.perCustomerLimitHint")}
              />
            </div>
            <Switch
              {...form.register("isActive")}
              disabled={isArchived}
              label={t("form.isActive")}
              description={t("form.isActiveHint")}
              className="border-t border-line pt-5"
            />
          </Card>
        </div>
        <div className="lg:sticky lg:top-24">
          <CouponSummary values={values} />
        </div>
      </div>

      {saved ? (
        !isArchived && (
          <SaveBar
            state={
              conflict ? "conflict" : errorCount > 0 ? "errors" : isDirty ? "unsaved" : "saved"
            }
            saving={isSaving}
            savedAt={null}
            savedBy={null}
            onDiscard={settings.discard}
          />
        )
      ) : (
        <StickyBar
          dot={errorCount > 0 ? "errors" : "unsaved"}
          text={errorCount > 0 ? tStore("bar.errors") : t("form.notSaved")}
        >
          <Button variant="ghost" href={list}>
            {t("form.cancel")}
          </Button>
          <Button type="submit" loading={isSaving} className="max-sm:flex-1">
            {t("form.save")}
          </Button>
        </StickyBar>
      )}
    </form>
  );
}

/** Something that cannot change any more, where its field was. */
function Fixed({ label, note, children }: { label: string; note?: string; children: ReactNode }) {
  return (
    <dl className="grid content-start gap-1.5">
      <dt className="text-label text-ink">{label}</dt>
      <dd className="text-body text-ink">{children}</dd>
      {note && <dd className="text-body-sm text-ink-muted">{note}</dd>}
    </dl>
  );
}
