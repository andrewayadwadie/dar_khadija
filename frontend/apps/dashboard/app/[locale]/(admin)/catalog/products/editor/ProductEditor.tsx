"use client";

import { ApiError, useApi } from "@dar-khadija/api-client";
import {
  Alert,
  Badge,
  Button,
  Icon,
  Modal,
  Select,
  Skeleton,
  TextArea,
  TextField,
  useLocale,
} from "@dar-khadija/ui";
import { zodResolver } from "@hookform/resolvers/zod";
import { useQueries, useQueryClient } from "@tanstack/react-query";
import { ExternalLink } from "lucide-react";
import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { flushSync } from "react-dom";
import { Controller, useWatch } from "react-hook-form";
import { BilingualFields, type ContentLanguage } from "@/components/BilingualFields";
import { Card } from "@/components/Card";
import { ProductImageManager } from "@/components/catalog/ProductImageManager";
import { type Lookup, VariantMatrix } from "@/components/catalog/VariantMatrix";
import { FormError } from "@/components/FormError";
import { LoadError } from "@/components/PageGuard";
import { PageHeader } from "@/components/PageHeader";
import { RichTextEditor } from "@/components/RichTextEditor";
import { useToast } from "@/components/ToastProvider";
import { storefrontUrl } from "@/lib/storefront";
import { errorCode, useErrorText } from "@/lib/use-error-text";
import { useSettingsForm } from "@/lib/use-settings-form";
import { useReadOnly } from "@/lib/write-access";
import { Conflict, type Difference } from "../../../settings/store/Conflict";
import { StickyBar } from "../../../settings/store/SaveBar";
import { useDuplicate } from "../columns";
import { useCategoryChoices } from "../products";
import { ChipPicker, LookupSelect, offered, TagPicker } from "./pickers";
import {
  changesIn,
  checklist,
  fieldOf,
  languageOf,
  MAX,
  matrixOf,
  mergeProduct,
  type Missing,
  missingIn,
  productSchema,
  type ProductValues,
  type ProductView,
  suffixOf,
  toBody,
  toValues,
  toVariants,
} from "./product-form";

const LIST = "/api/v1/admin/products";
const PRODUCT = "/api/v1/admin/products/{id}";
const KINDS = [
  "product-types",
  "age-groups",
  "colors",
  "sizes",
  "tags",
  "materials",
  "occasions",
  "seasons",
  "fits",
] as const;
type Kind = (typeof KINDS)[number];
type Lookups = Record<Kind, Lookup[]>;

const languageNames = { ar: "العربية", en: "English" };

/** The fields in the order of the form, for the conflict's table. */
const FIELD_ORDER: (keyof ProductValues)[] = [
  "nameAr",
  "nameEn",
  "slug",
  "shortDescriptionAr",
  "shortDescriptionEn",
  "descriptionAr",
  "descriptionEn",
  "images",
  "matrix",
  "price",
  "compareAtPrice",
  "costPrice",
  "tagIds",
  "searchKeywordsAr",
  "searchKeywordsEn",
  "materialId",
  "fitId",
  "seasonId",
  "occasionIds",
  "careAr",
  "careEn",
  "modelInfoAr",
  "modelInfoEn",
  "videoUrl",
  "weightGrams",
  "seoTitleAr",
  "seoTitleEn",
  "seoDescriptionAr",
  "seoDescriptionEn",
  "newUntil",
  "categoryId",
  "productTypeId",
  "ageGroupId",
];

/** The message of each field's label, by the name without its language. */
const LABELS = {
  name: "name",
  slug: "slug",
  shortDescription: "shortDescription",
  description: "description",
  images: "picturesOrder",
  matrix: "variantsField",
  price: "price",
  compareAtPrice: "compareAt",
  costPrice: "cost",
  tagIds: "tags",
  searchKeywords: "keywords",
  materialId: "material",
  fitId: "fit",
  seasonId: "season",
  occasionIds: "occasions",
  care: "care",
  modelInfo: "modelInfo",
  videoUrl: "video",
  weightGrams: "weight",
  seoTitle: "seoTitle",
  seoDescription: "seoDescription",
  newUntil: "newUntil",
  categoryId: "category",
  productTypeId: "type",
  ageGroupId: "ageGroup",
} as const;
const LEFT_TO_RIGHT = new Set([
  "slug",
  "price",
  "compareAtPrice",
  "costPrice",
  "videoUrl",
  "weightGrams",
  "newUntil",
]);
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** Each bilingual field belongs to one group of tabs. */
const groupOf = (field: string) =>
  /^(name|shortDescription|description)/.test(field)
    ? "basics"
    : /^(care|modelInfo|searchKeywords)/.test(field)
      ? "organise"
      : "seo";
type Group = ReturnType<typeof groupOf>;

/** The new product (`productId` null) or one to edit, with everything its form offers. */
export function ProductEditor({ productId }: { productId: number | null }) {
  const t = useTranslations("dashboard");
  const api = useApi();
  const product = api.useQuery(
    "get",
    PRODUCT,
    { params: { path: { id: productId ?? 0 } } },
    { enabled: productId !== null },
  );
  const lookups = useQueries({
    queries: KINDS.map((kind) =>
      api.queryOptions("get", "/api/v1/admin/lookups/{kind}", { params: { path: { kind } } }),
    ),
  });
  const categories = useCategoryChoices();
  const threshold = api.useQuery("get", "/api/v1/settings/public").data?.lowStockThreshold;

  const lists = lookups.every((each) => each.data)
    ? (Object.fromEntries(KINDS.map((kind, at) => [kind, lookups[at]?.data ?? []])) as Lookups)
    : null;
  const failed = product.isError || lookups.some((each) => each.isError);

  if (product.isError && errorCode(product.error) === "PRODUCT_NOT_FOUND") {
    return <NotFound />;
  }
  if (lists && categories && (productId === null || product.data)) {
    return (
      <ProductForm
        key={product.data?.id ?? "new"}
        saved={product.data ?? null}
        lookups={lists}
        categories={categories}
        lowStockThreshold={threshold ?? 0}
      />
    );
  }
  if (failed) {
    return (
      <LoadError
        onRetry={() => {
          void product.refetch();
          for (const each of lookups) if (each.isError) void each.refetch();
        }}
      />
    );
  }
  return (
    <div role="status" aria-label={t("common.loading")} className="grid gap-6">
      <Skeleton className="h-24 rounded-lg!" />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <Skeleton className="h-200 rounded-lg!" />
        <Skeleton className="h-120 rounded-lg!" />
      </div>
    </div>
  );
}

function NotFound() {
  const t = useTranslations("dashboard.catalog");
  const { lang } = useLocale();
  return (
    <div className="grid gap-4">
      <PageHeader title={t("editor.notFound")} />
      <Button variant="outline" href={`/${lang}/catalog/products`} className="justify-self-start">
        {t("editor.back")}
      </Button>
    </div>
  );
}

interface ProductFormProps {
  saved: ProductView | null;
  lookups: Lookups;
  categories: { id: number; label: string }[];
  lowStockThreshold: number;
}

function ProductForm({ saved, lookups, categories, lowStockThreshold }: ProductFormProps) {
  const t = useTranslations("dashboard.catalog.editor");
  const tList = useTranslations("dashboard.catalog.products");
  const tStore = useTranslations("dashboard.store");
  const tImages = useTranslations("dashboard.catalog.images");
  const tVariants = useTranslations("dashboard.catalog.variants");
  const tCommon = useTranslations("dashboard.common");
  const { num, lang } = useLocale();
  const toast = useToast();
  const errorText = useErrorText();
  const router = useRouter();
  const api = useApi();
  const queryClient = useQueryClient();
  const readOnly = useReadOnly();
  const duplicate = useDuplicate();

  const create = api.useMutation("post", LIST);
  const update = api.useMutation("put", PRODUCT);
  const saveVariants = api.useMutation("put", "/api/v1/admin/products/{id}/variants");
  const describeImage = api.useMutation("patch", "/api/v1/admin/products/{id}/images/{imageId}");
  const orderImages = api.useMutation("put", "/api/v1/admin/products/{id}/images/order");
  const publishProduct = api.useMutation("post", "/api/v1/admin/products/{id}/publish");
  const archiveProduct = api.useMutation("post", "/api/v1/admin/products/{id}/archive");

  /** Known once the first save has made the product. */
  const productId = useRef(saved?.id ?? null);
  const queryOf = (id: number) => api.queryOptions("get", PRODUCT, { params: { path: { id } } });
  const [languages, setLanguages] = useState<Record<Group, ContentLanguage>>({
    basics: "ar",
    organise: "ar",
    seo: "ar",
  });
  /** What the server said publishing still needs, after she asked. */
  const [refused, setRefused] = useState<Missing[] | null>(null);
  const [archiving, setArchiving] = useState(false);
  const description = {
    ar: useRef<{ focus: () => void }>(null),
    en: useRef<{ focus: () => void }>(null),
  };

  const settings = useSettingsForm<ProductValues, ProductView | null, string>({
    saved,
    versionOf: (product) => product?.rowVersion ?? "",
    toValues,
    resolver: zodResolver(productSchema(t, num)),
    save: send,
    loadLatest: () => {
      const id = productId.current;
      if (id === null) return Promise.resolve(null);
      return queryClient.fetchQuery({ ...queryOf(id), staleTime: 0 });
    },
    merge: mergeProduct,
    fieldOf,
    onMistakes: show,
    onSaved(next, isPublished) {
      if (!next) return;
      const isNew = saved === null;
      queryClient.setQueryData(queryOf(next.id).queryKey, next);
      void queryClient.invalidateQueries({ queryKey: ["get", LIST] });
      if (isPublished) setRefused(null);
      toast(
        "success",
        t(
          isPublished
            ? "published"
            : isNew
              ? "created"
              : next.status === "Active"
                ? "saved"
                : "draftSaved",
        ),
      );
      if (isNew) router.replace(`/${lang}/catalog/products/${next.id}/edit`);
    },
  });
  const { form, base, isDirty, isSaving, conflict, error, errorCount } = settings;
  const { errors } = form.formState;
  const values = useWatch({ control: form.control }) as ProductValues;
  const missing = missingIn(values);

  /** Up to four calls, each with the row version the last one returned. */
  async function send(values: ProductValues, version: string): Promise<ProductView | null> {
    let id = productId.current;
    let latest: ProductView | null = null;
    try {
      if (id === null) {
        latest = await create.mutateAsync({ body: toBody(values, null) });
        productId.current = id = latest.id;
        if (!same(values.matrix, matrixOf(latest.variants))) {
          latest = await saveVariants.mutateAsync({
            params: { path: { id } },
            body: toVariants(values.matrix, latest.rowVersion),
          });
        }
        return latest;
      }

      const changes = changesIn(toValues(settings.base), values);
      let rowVersion = version;
      if (changes.fields) {
        latest = await update.mutateAsync({
          params: { path: { id } },
          body: toBody(values, rowVersion),
        });
        rowVersion = latest.rowVersion;
      }
      if (changes.matrix) {
        latest = await saveVariants.mutateAsync({
          params: { path: { id } },
          body: toVariants(values.matrix, rowVersion),
        });
        rowVersion = latest.rowVersion;
      }
      for (const image of changes.described) {
        latest = await describeImage.mutateAsync({
          params: { path: { id, imageId: image.id } },
          body: {
            altAr: image.altAr?.trim() || null,
            altEn: image.altEn?.trim() || null,
            colorId: image.colorId,
          },
        });
        rowVersion = latest.rowVersion;
      }
      if (changes.order) {
        latest = await orderImages.mutateAsync({
          params: { path: { id } },
          body: { rowVersion, ids: values.images.map((image) => image.id) },
        });
      }
      return latest ?? settings.base;
    } catch (failure) {
      // What was saved before the failure stays saved: the form moves on to it.
      if (latest) settings.rebase(latest);
      throw failure;
    }
  }

  /** Opens the tab of the first of these fields, and puts her in it. */
  function show(fields: string[]) {
    const field = fields[0];
    if (!field) return;
    if (field === "image" || field === "variant" || field.startsWith("matrix")) {
      const id = field === "image" ? "product-images" : "product-variants";
      document.getElementById(id)?.scrollIntoView({ block: "start" });
      return;
    }
    const language = languageOf(field);
    if (language) flushSync(() => setLanguages((now) => ({ ...now, [groupOf(field)]: language })));
    if (field.startsWith("description")) description[language ?? "ar"].current?.focus();
    else form.setFocus(field as keyof ProductValues);
  }

  function publish() {
    if (missing.length > 0) {
      setRefused(missing);
      show(missing);
      return;
    }
    settings.submitThen(async () => {
      const id = productId.current;
      if (id === null) throw new Error("The product was not made.");
      try {
        return await publishProduct.mutateAsync({ params: { path: { id } } });
      } catch (failure) {
        if (failure instanceof ApiError && failure.missing) {
          setRefused(failure.missing as Missing[]);
        }
        throw failure;
      }
    });
  }

  function archive() {
    const id = productId.current;
    if (id === null) return;
    archiveProduct.mutate(
      { params: { path: { id } } },
      {
        onSuccess(next) {
          setArchiving(false);
          queryClient.setQueryData(queryOf(id).queryKey, next);
          void queryClient.invalidateQueries({ queryKey: ["get", LIST] });
          settings.rebase(next);
          toast("success", t("archived"));
        },
        onError: (failure) => toast("danger", errorText(failure)),
      },
    );
  }

  function errorOf(field: keyof ProductValues) {
    const message = errors[field]?.message;
    if (typeof message === "string") return message;
    const isNeeded = refused !== null && (refused as string[]).includes(field);
    return isNeeded ? t("neededToPublish") : undefined;
  }

  const text = (field: keyof ProductValues & string) => ({
    ...form.register(field),
    error: errorOf(field),
    readOnly,
  });
  const counter = (field: keyof ProductValues & string, max: number) => {
    const value = values[field];
    const length = typeof value === "string" ? value.trim().length : 0;
    return tStore("counter", { count: num(length), max: num(max) });
  };
  const missingOf = (each: ContentLanguage) =>
    missing.filter((field) => languageOf(field) === each);
  const none = { ar: [], en: [] };
  const groupProps = (group: Group, label: string) => ({
    label,
    language: languages[group],
    onLanguageChange: (language: ContentLanguage) =>
      setLanguages((now) => ({ ...now, [group]: language })),
  });

  function labelOf(key: keyof ProductValues) {
    const language = languageOf(key);
    const stem = (language ? key.slice(0, -2) : key) as keyof typeof LABELS;
    const label = t(LABELS[stem]);
    return language
      ? {
          label: t("fieldIn", { field: label, language: languageNames[language] }),
          ltr: language === "en",
        }
      : { label, ltr: LEFT_TO_RIGHT.has(key) };
  }

  /** How a value reads in the conflict's table. */
  function describe(key: keyof ProductValues, value: ProductValues[keyof ProductValues]): string {
    const named = (items: readonly Lookup[], ids: number[]) =>
      ids
        .map((id) => items.find((item) => item.id === id))
        .map((item) => (item ? ((lang === "en" ? item.nameEn : item.nameAr) ?? "") : ""))
        .join("، ");
    const ids = (raw: unknown) =>
      (Array.isArray(raw) ? raw : raw === "" ? [] : [raw]).map(Number) as number[];
    switch (key) {
      case "categoryId":
        return categories.find((each) => String(each.id) === value)?.label ?? "";
      case "productTypeId":
        return named(lookups["product-types"], ids(value));
      case "ageGroupId":
        return named(lookups["age-groups"], ids(value));
      case "materialId":
        return named(lookups.materials, ids(value));
      case "fitId":
        return named(lookups.fits, ids(value));
      case "seasonId":
        return named(lookups.seasons, ids(value));
      case "tagIds":
        return named(lookups.tags, ids(value));
      case "occasionIds":
        return named(lookups.occasions, ids(value));
      case "matrix": {
        const matrix = value as ProductValues["matrix"];
        const pieces = matrix.rows.reduce((sum, row) => sum + row.stockQuantity, 0);
        return tVariants("total", {
          pieces: tVariants("pieces", { count: pieces, n: num(pieces) }),
          variants: tVariants("count", { count: matrix.rows.length, n: num(matrix.rows.length) }),
        });
      }
      case "images": {
        const images = value as ProductValues["images"];
        return tImages("count", { count: images.length, n: num(images.length) });
      }
      default:
        return typeof value === "string" ? value.trim() : "";
    }
  }

  const status = base?.status ?? "Draft";
  const name = (
    lang === "en" ? values.nameEn || values.nameAr : values.nameAr || values.nameEn
  ).trim();
  const title = base ? name || tList("untitled") : t("newTitle");
  const chosenColors = offered(lookups.colors, values.matrix.colorIds).filter((color) =>
    values.matrix.colorIds.includes(color.id),
  );
  const isLive = status === "Active";
  const needs = checklist
    .filter(({ needs }) => needs.some((field) => missing.includes(field)))
    .map(({ key }) => t(`checklist.${key}`));
  const showError =
    errorCode(error) !== "PRODUCT_NOT_PUBLISHABLE" || refused === null ? error : null;

  return (
    <form noValidate onSubmit={settings.submit} className="grid grid-cols-1 gap-6">
      <PageHeader
        title={title}
        lead={base ? undefined : t("newLead")}
        breadcrumbs={[
          { label: tList("title"), href: `/${lang}/catalog/products` },
          { label: title },
        ]}
      />
      {base && (
        <div className="-mt-3 flex flex-wrap items-center justify-between gap-3">
          <Badge tone={isLive ? "success" : status === "Archived" ? "neutral" : "warning"}>
            {tList(`statuses.${status}`)}
          </Badge>
          <div className="flex flex-wrap items-center gap-2">
            {isLive && (
              <a
                href={`${storefrontUrl}/${lang}/p/${base.slug}`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex min-h-11 items-center gap-1.5 px-2 text-label text-accent-text underline-offset-4 hover:underline"
              >
                {t("preview")}
                <span className="sr-only">({t("opensNewTab")})</span>
                <Icon name={ExternalLink} size={16} />
              </a>
            )}
            {!readOnly && (
              <Button
                variant="outline"
                loading={duplicate.pending}
                onClick={() => duplicate.run(base.id, title)}
              >
                {t("duplicate")}
              </Button>
            )}
            {!readOnly && status !== "Archived" && (
              <Button variant="outline" onClick={() => setArchiving(true)}>
                {t("archive")}
              </Button>
            )}
          </div>
        </div>
      )}

      {conflict && (
        <Conflict
          savedAt={null}
          savedBy={null}
          differences={differences(form.getValues(), toValues(conflict), describe, labelOf)}
          onTakeLatest={settings.takeLatest}
          onApplyMine={settings.applyMine}
        />
      )}
      {errorCount > 0 && (
        <Alert tone="danger" title={tStore("errors.title")}>
          {tStore("errors.lead", { count: errorCount })}
        </Alert>
      )}
      {refused && refused.length > 0 && (
        <Alert tone="danger" title={t("refusedTitle")} onClose={() => setRefused(null)}>
          <p>{t("refusedLead")}</p>
          <ul className="mt-1 list-disc ps-5">
            {refused.map((key) => (
              <li key={key}>{tList(`missing.${key}`)}</li>
            ))}
          </ul>
        </Alert>
      )}
      <FormError error={showError} />

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="grid min-w-0 gap-6">
          <Card title={t("basics")} lead={t("basicsLead")}>
            <BilingualFields
              {...groupProps("basics", t("languages"))}
              missing={{ ar: missingOf("ar"), en: missingOf("en") }}
            >
              {(language, field) => {
                const suffix = suffixOf[language];
                return (
                  <>
                    <TextField
                      key={`name${suffix}`}
                      {...text(`name${suffix}`)}
                      {...field}
                      label={t("name")}
                      maxLength={MAX.name}
                    />
                    {language === "en" && (
                      <SlugField
                        {...text("slug")}
                        prefix={`${storefrontUrl.replace(/^https?:\/\//, "")}/${lang}/p/`}
                        label={t("slug")}
                        hint={base ? t("slugHint") : t("slugNew")}
                      />
                    )}
                    <TextArea
                      key={`shortDescription${suffix}`}
                      {...text(`shortDescription${suffix}`)}
                      {...field}
                      label={t("shortDescription")}
                      hint={counter(`shortDescription${suffix}`, MAX.shortDescription)}
                      rows={2}
                    />
                    <Controller
                      key={`description${suffix}`}
                      control={form.control}
                      name={`description${suffix}`}
                      render={({ field: rich }) => (
                        <RichTextEditor
                          ref={description[language]}
                          label={t("description")}
                          error={errorOf(`description${suffix}`)}
                          lang={language}
                          value={rich.value}
                          onChange={rich.onChange}
                          readOnly={readOnly}
                        />
                      )}
                    />
                  </>
                );
              }}
            </BilingualFields>
          </Card>

          <section id="product-images" className="scroll-mt-24">
            <Card title={t("pictures")} lead={tImages("lead")}>
              <Controller
                control={form.control}
                name="images"
                render={({ field }) => (
                  <ProductImageManager
                    productId={base?.id ?? null}
                    images={field.value}
                    onChange={field.onChange}
                    onServerChange={(next) => {
                      queryClient.setQueryData(queryOf(next.id).queryKey, next);
                      settings.rebase(next);
                    }}
                    colors={chosenColors}
                    readOnly={readOnly}
                  />
                )}
              />
              {refused?.includes("image") && (
                <p className="text-body-sm text-danger">{tList("missing.image")}</p>
              )}
            </Card>
          </section>

          <section id="product-variants" className="scroll-mt-24">
            <Card title={t("variantsField")} lead={tVariants("lead")}>
              <Controller
                control={form.control}
                name="matrix"
                render={({ field }) => (
                  <VariantMatrix
                    value={field.value}
                    onChange={field.onChange}
                    colors={lookups.colors}
                    sizes={lookups.sizes}
                    lowStockThreshold={lowStockThreshold}
                    historyHref={base ? `/${lang}/catalog/products/${base.id}/stock` : undefined}
                    error={refused?.includes("variant") ? tList("missing.variant") : undefined}
                    readOnly={readOnly}
                  />
                )}
              />
            </Card>
          </section>

          <Card title={t("pricing")}>
            <div className="grid gap-x-6 gap-y-5 md:grid-cols-3">
              <TextField
                {...text("price")}
                label={t("price")}
                hint={t("priceHint")}
                inputMode="decimal"
                dir="ltr"
              />
              <TextField
                {...text("compareAtPrice")}
                label={t("compareAt")}
                hint={t("compareAtHint")}
                inputMode="decimal"
                dir="ltr"
              />
              {/* The API sends no cost to an admin who may not change the catalogue. */}
              {!readOnly && (
                <TextField
                  {...text("costPrice")}
                  label={t("cost")}
                  hint={t("costHint")}
                  inputMode="decimal"
                  dir="ltr"
                />
              )}
            </div>
          </Card>

          <Card title={t("organise")}>
            <Controller
              control={form.control}
              name="tagIds"
              render={({ field }) => (
                <TagPicker
                  label={t("tags")}
                  hint={t("tagsHint")}
                  items={lookups.tags}
                  value={field.value}
                  onChange={field.onChange}
                  readOnly={readOnly}
                />
              )}
            />
            <div className="grid gap-x-6 gap-y-5 md:grid-cols-3">
              {(
                [
                  ["materialId", "materials", "material"],
                  ["fitId", "fits", "fit"],
                  ["seasonId", "seasons", "season"],
                ] as const
              ).map(([field, kind, label]) => (
                <LookupSelect
                  key={field}
                  {...form.register(field)}
                  value={values[field]}
                  label={t(label)}
                  items={lookups[kind]}
                  optional
                  disabled={readOnly}
                />
              ))}
            </div>
            <Controller
              control={form.control}
              name="occasionIds"
              render={({ field }) => (
                <ChipPicker
                  label={t("occasions")}
                  items={lookups.occasions}
                  value={field.value}
                  onChange={field.onChange}
                  readOnly={readOnly}
                />
              )}
            />
            <BilingualFields {...groupProps("organise", t("organiseLanguages"))} missing={none}>
              {(language, field) => {
                const suffix = suffixOf[language];
                return (
                  <>
                    <TextField
                      key={`searchKeywords${suffix}`}
                      {...text(`searchKeywords${suffix}`)}
                      {...field}
                      label={t("keywords")}
                      hint={t("keywordsHint")}
                      maxLength={MAX.keywords}
                    />
                    <div className="grid gap-x-6 gap-y-5 md:grid-cols-2">
                      <TextArea
                        key={`care${suffix}`}
                        {...text(`care${suffix}`)}
                        {...field}
                        label={t("care")}
                      />
                      <TextArea
                        key={`modelInfo${suffix}`}
                        {...text(`modelInfo${suffix}`)}
                        {...field}
                        label={t("modelInfo")}
                      />
                    </div>
                  </>
                );
              }}
            </BilingualFields>
            <div className="grid gap-x-6 gap-y-5 md:grid-cols-2">
              <TextField {...text("videoUrl")} label={t("video")} type="url" />
              <TextField
                {...text("weightGrams")}
                label={t("weight")}
                hint={t("weightHint")}
                inputMode="numeric"
                dir="ltr"
              />
            </div>
          </Card>

          <Card title={t("seo")} lead={t("seoLead")}>
            <BilingualFields {...groupProps("seo", t("seoLanguages"))} missing={none}>
              {(language, field) => {
                const suffix = suffixOf[language];
                return (
                  <div className="grid gap-x-6 gap-y-5 md:grid-cols-2">
                    <TextField
                      key={`seoTitle${suffix}`}
                      {...text(`seoTitle${suffix}`)}
                      {...field}
                      label={t("seoTitle")}
                      hint={counter(`seoTitle${suffix}`, MAX.seoTitle)}
                    />
                    <TextField
                      key={`seoDescription${suffix}`}
                      {...text(`seoDescription${suffix}`)}
                      {...field}
                      label={t("seoDescription")}
                      hint={counter(`seoDescription${suffix}`, MAX.seoDescription)}
                    />
                  </div>
                );
              }}
            </BilingualFields>
          </Card>
        </div>

        <aside className="grid gap-6">
          <Card title={t("status")}>
            <dl className="grid gap-1">
              <dt className="text-label text-ink">{t("publishedAt")}</dt>
              <dd className="text-body text-ink-muted">
                {base?.publishedAt ? <When at={base.publishedAt} /> : t("notPublished")}
              </dd>
            </dl>
            <TextField
              {...text("newUntil")}
              type="date"
              dir="ltr"
              label={t("newUntil")}
              hint={t("newUntilHint")}
            />
          </Card>

          <Card title={t("classify")}>
            <Select
              {...form.register("categoryId")}
              placeholder={t("choose")}
              value={values.categoryId}
              label={t("category")}
              error={errorOf("categoryId")}
              disabled={readOnly}
              options={categories.map((each) => ({ value: String(each.id), label: each.label }))}
            />
            <LookupSelect
              {...form.register("productTypeId")}
              value={values.productTypeId}
              label={t("type")}
              items={lookups["product-types"]}
              error={errorOf("productTypeId")}
              disabled={readOnly}
            />
            <LookupSelect
              {...form.register("ageGroupId")}
              value={values.ageGroupId}
              label={t("ageGroup")}
              items={lookups["age-groups"]}
              error={errorOf("ageGroupId")}
              disabled={readOnly}
            />
          </Card>

          <Checklist missing={missing} />
        </aside>
      </div>

      {!readOnly && (
        <StickyBar
          dot={
            conflict
              ? "conflict"
              : errorCount > 0
                ? "errors"
                : isDirty || !base
                  ? "unsaved"
                  : "saved"
          }
          text={
            conflict
              ? tStore("bar.conflict")
              : errorCount > 0
                ? tStore("bar.errors")
                : isDirty || !base
                  ? tStore("bar.unsaved")
                  : t(`states.${status}`)
          }
          detail={!isLive && needs.length > 0 ? t("needs", { list: needs.join("، ") }) : undefined}
        >
          {isDirty && base && (
            <Button variant="ghost" disabled={isSaving} onClick={settings.discard}>
              {tStore("bar.discard")}
            </Button>
          )}
          {isLive ? (
            <Button
              type="submit"
              variant={conflict ? "outline" : "primary"}
              disabled={!isDirty || conflict !== null}
              loading={isSaving}
              className="max-sm:flex-1"
            >
              {t("save")}
            </Button>
          ) : (
            <>
              <Button
                type="submit"
                variant="outline"
                disabled={(base !== null && !isDirty) || conflict !== null}
                loading={isSaving && !publishProduct.isPending}
                className="max-sm:flex-1"
              >
                {t("saveDraft")}
              </Button>
              {/* With a conflict the primary button is the one that settles it. */}
              <Button
                variant={conflict ? "outline" : "primary"}
                disabled={conflict !== null}
                loading={publishProduct.isPending}
                onClick={publish}
                className="max-sm:flex-1"
              >
                {t(status === "Archived" ? "republish" : "publish")}
              </Button>
            </>
          )}
        </StickyBar>
      )}

      <Modal
        open={archiving}
        onClose={() => setArchiving(false)}
        title={t("archiveTitle")}
        footer={
          <>
            <Button loading={archiveProduct.isPending} onClick={archive}>
              {t("archiveConfirm")}
            </Button>
            <Button variant="ghost" onClick={() => setArchiving(false)}>
              {tCommon("cancel")}
            </Button>
          </>
        }
      >
        <p className="text-body text-ink">{t("archiveLead")}</p>
      </Modal>
    </form>
  );
}

interface SlugFieldProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label: string;
  hint: string;
  error?: string;
  prefix: string;
  ref?: React.Ref<HTMLInputElement>;
}

/** The link as it will read in the store: the address before it, the slug typed after. */
function SlugField({ label, hint, error, prefix, id, ...rest }: SlugFieldProps) {
  const own = `slug-${prefix.length}`;
  const inputId = id ?? own;
  return (
    <div className="grid gap-1.5" dir="ltr">
      <label htmlFor={inputId} className="text-label text-ink" dir="auto">
        {label}
      </label>
      <div
        className={`flex h-12 items-stretch overflow-hidden rounded-sm border-[1.5px] bg-surface-raised shadow-xs focus-within:outline-2 focus-within:outline-offset-1 focus-within:outline-focus ${error ? "border-danger" : "border-line-strong"}`}
      >
        <span className="flex items-center border-e border-line bg-surface-sunken px-3 text-body-sm text-ink-muted">
          {prefix}
        </span>
        <input
          {...rest}
          id={inputId}
          lang="en"
          aria-invalid={error ? true : undefined}
          aria-describedby={`${inputId}-message`}
          className="min-w-0 flex-1 bg-transparent px-3 text-body text-ink outline-none"
        />
      </div>
      <p
        id={`${inputId}-message`}
        dir="auto"
        className={`text-body-sm ${error ? "text-danger" : "text-ink-muted"}`}
      >
        {error ?? hint}
      </p>
    </div>
  );
}

function When({ at }: { at: string }) {
  const { lang } = useLocale();
  const text = new Intl.DateTimeFormat(lang === "ar" ? "ar-EG" : "en-GB", {
    dateStyle: "long",
    timeStyle: "short",
    timeZone: "Africa/Cairo",
  }).format(new Date(at));
  return <time dateTime={at}>{text}</time>;
}

function Checklist({ missing }: { missing: Missing[] }) {
  const t = useTranslations("dashboard.catalog.editor");
  const { num } = useLocale();
  const done = checklist.filter(({ needs }) => needs.every((field) => !missing.includes(field)));
  return (
    <Card
      title={t("ready")}
      lead={t("readyCount", { done: num(done.length), total: num(checklist.length) })}
    >
      <ul className="grid gap-2.5">
        {checklist.map(({ key, needs }) => {
          const isDone = needs.every((field) => !missing.includes(field));
          return (
            <li key={key} className="flex items-center gap-2.5 text-body-sm text-ink">
              <span
                aria-hidden
                className={`grid size-6 flex-none place-items-center rounded-full ${isDone ? "bg-success-soft text-success" : "bg-warning-soft text-warning"}`}
              >
                <Icon name={isDone ? "check" : "close"} size={14} />
              </span>
              {t(`checklist.${key}`)}
              <span className="sr-only">({t(isDone ? "done" : "notDone")})</span>
            </li>
          );
        })}
      </ul>
    </Card>
  );
}

function differences(
  mine: ProductValues,
  latest: ProductValues,
  describe: (key: keyof ProductValues, value: ProductValues[keyof ProductValues]) => string,
  labelOf: (key: keyof ProductValues) => { label: string; ltr: boolean },
): Difference[] {
  const differing = FIELD_ORDER.filter((key) => !same(mine[key], latest[key]));
  return differing.map((key) => {
    const { label, ltr } = labelOf(key);
    if (key === "descriptionAr" || key === "descriptionEn") {
      const plain = (html: string) =>
        html
          .replace(/<[^>]*>/g, " ")
          .replace(/\s+/g, " ")
          .trim();
      return { field: label, mine: plain(mine[key].html), latest: plain(latest[key].html), ltr };
    }
    return {
      field: label,
      mine: describe(key, mine[key]),
      latest: describe(key, latest[key]),
      ltr,
    };
  });
}
