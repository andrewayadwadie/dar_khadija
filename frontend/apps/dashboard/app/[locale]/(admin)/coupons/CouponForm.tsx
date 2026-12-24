"use client";

import { useApi } from "@dar-khadija/api-client";
import { Alert, Button, Checkbox, Switch, TextArea, TextField, useLocale } from "@dar-khadija/ui";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { flushSync } from "react-dom";
import { Controller, useWatch } from "react-hook-form";
import { BilingualFields, type ContentLanguage } from "@/components/BilingualFields";
import { Card } from "@/components/Card";
import { Choices } from "@/components/Choices";
import { FormError } from "@/components/FormError";
import { PageHeader } from "@/components/PageHeader";
import { CategoryPicker } from "@/components/pickers/CategoryPicker";
import { ProductPicker } from "@/components/pickers/ProductPicker";
import { useToast } from "@/components/ToastProvider";
import { useErrorText } from "@/lib/use-error-text";
import { mergeFields, useSettingsForm } from "@/lib/use-settings-form";
import { StickyBar } from "../settings/store/SaveBar";
import {
  canExclude,
  cleanCode,
  couponSchema,
  couponScopes,
  couponTypes,
  type CouponValues,
  type CouponView,
  emptyCoupon,
  fieldOf,
  hasMaximum,
  hasValue,
  MAX,
  toBody,
  toValues,
} from "./coupon-form";
import { CouponSummary } from "./CouponSummary";

const LIST = "/api/v1/admin/coupons";
const pair = "grid gap-x-6 gap-y-5 md:grid-cols-2";

/** A new coupon: its code, what it gives, and when and for what it works. */
export function CouponForm() {
  const t = useTranslations("dashboard.coupons");
  const tErrors = useTranslations("dashboard.coupons.errors");
  const tStore = useTranslations("dashboard.store");
  const { lang, num } = useLocale();
  const router = useRouter();
  const toast = useToast();
  const api = useApi();
  const queryClient = useQueryClient();
  const create = api.useMutation("post", LIST);
  const [language, setLanguage] = useState<ContentLanguage>("ar");
  /** A new coupon starts when she opened the form, until she says otherwise. */
  const [opened] = useState(() => new Date());

  const settings = useSettingsForm<CouponValues, CouponView | null, string>({
    saved: null,
    versionOf: (coupon) => coupon?.version ?? "",
    toValues: (coupon) => toValues(coupon, opened),
    resolver: zodResolver(couponSchema(tErrors, num)),
    save: (values) => create.mutateAsync({ body: toBody(values) }),
    loadLatest: () => Promise.resolve(null),
    merge: mergeFields,
    fieldOf,
    messageOf: (code) => (code === "COUPON_CODE_TAKEN" ? tErrors("codeTaken") : undefined),
    onMistakes: show,
    onSaved(coupon) {
      void queryClient.invalidateQueries({ queryKey: ["get", LIST] });
      toast("success", t("form.created", { code: coupon?.code ?? "" }));
      router.push(`/${lang}/coupons`);
    },
  });
  const { form, error, errorCount, isSaving } = settings;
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

  return (
    <form noValidate onSubmit={settings.submit} className="grid grid-cols-1 gap-6">
      <PageHeader
        title={t("new")}
        lead={t("form.newLead")}
        breadcrumbs={[{ label: t("title"), href: `/${lang}/coupons` }, { label: t("new") }]}
      />
      {errorCount > 0 && (
        <Alert tone="danger" title={tStore("errors.title")}>
          {tStore("errors.lead", { count: errorCount })}
        </Alert>
      )}
      <FormError error={error} />

      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="grid min-w-0 grid-cols-1 gap-6">
          <Card title={t("form.code")} lead={t("form.codeLead")}>
            <CodeField
              {...text("code")}
              onBlur={() => form.setValue("code", cleanCode(form.getValues("code")))}
              onGenerate={(code) =>
                form.setValue("code", code, { shouldDirty: true, shouldValidate: true })
              }
            />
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
            <Controller
              control={form.control}
              name="type"
              render={({ field }) => (
                <Choices
                  label={t("form.type")}
                  look="chips"
                  options={couponTypes.map((type) => ({ value: type, label: t(`types.${type}`) }))}
                  value={field.value}
                  onChange={(type) => {
                    field.onChange(type);
                    // A mistake in a percentage is not one in pounds.
                    form.clearErrors(["value", "maxDiscount"]);
                  }}
                />
              )}
            />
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
              label={t("form.firstOrderOnly")}
              description={t("form.firstOrderOnlyHint")}
            />
            <Checkbox
              {...form.register("excludeSaleItems")}
              label={t("form.excludeSaleItems")}
              description={t("form.excludeSaleItemsHint")}
            />
          </Card>

          <Card title={t("form.products")}>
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
                      error={fieldState.error?.message}
                      value={field.value}
                      onChange={field.onChange}
                    />
                  )}
                />
              ))}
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
              <TextField
                {...number("usageLimit")}
                label={t("form.usageLimit")}
                hint={t("form.usageLimitHint")}
              />
              <TextField
                {...number("perCustomerLimit")}
                label={t("form.perCustomerLimit")}
                hint={t("form.perCustomerLimitHint")}
              />
            </div>
            <Switch
              {...form.register("isActive")}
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

      <StickyBar
        dot={errorCount > 0 ? "errors" : "unsaved"}
        text={errorCount > 0 ? tStore("bar.errors") : t("form.notSaved")}
      >
        <Button variant="ghost" href={`/${lang}/coupons`}>
          {t("form.cancel")}
        </Button>
        <Button type="submit" loading={isSaving} className="max-sm:flex-1">
          {t("form.save")}
        </Button>
      </StickyBar>
    </form>
  );
}

/** The code, typed or made by the server, which knows the codes that are taken. */
function CodeField({
  onGenerate,
  ...field
}: Omit<React.ComponentProps<typeof TextField>, "label"> & { onGenerate: (code: string) => void }) {
  const t = useTranslations("dashboard.coupons.form");
  const errorText = useErrorText();
  const toast = useToast();
  const api = useApi();
  const queryClient = useQueryClient();
  const generate = useMutation({
    mutationFn: () =>
      // Never the code of before: each press is a new one.
      queryClient.fetchQuery({
        ...api.queryOptions("get", "/api/v1/admin/coupons/new-code"),
        staleTime: 0,
      }),
    onSuccess: ({ code }) => onGenerate(code),
    onError: (error) => toast("danger", errorText(error)),
  });

  return (
    <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3">
      <TextField
        {...field}
        label={t("code")}
        hint={t("codeHint")}
        dir="ltr"
        autoCapitalize="characters"
        spellCheck={false}
      />
      {/* Beside the field, not beside its label. */}
      <Button
        variant="outline"
        loading={generate.isPending}
        onClick={() => generate.mutate()}
        className="mt-7"
      >
        {t("generate")}
      </Button>
      <span role="status" className="sr-only">
        {generate.data && t("generated", { code: generate.data.code })}
      </span>
    </div>
  );
}
