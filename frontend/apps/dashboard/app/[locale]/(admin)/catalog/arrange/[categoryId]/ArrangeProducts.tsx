"use client";

import { useApi } from "@dar-khadija/api-client";
import { Button, Icon, Select, Skeleton, TextField, useLocale } from "@dar-khadija/ui";
import { useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { type OrderedProduct, OrderedProductCard } from "@/components/catalog/OrderedProductCard";
import { FormError } from "@/components/FormError";
import { LoadError } from "@/components/PageGuard";
import { PageHeader } from "@/components/PageHeader";
import { SortableGrid } from "@/components/SortableGrid";
import { useToast } from "@/components/ToastProvider";
import { errorCode } from "@/lib/use-error-text";
import { useUnsavedWarning } from "@/lib/use-settings-form";
import { useReadOnly } from "@/lib/write-access";
import { StickyBar } from "../../../settings/store/SaveBar";
import { useCategoryChoices, useProductName } from "../../products/products";

const ORDER = "/api/v1/admin/categories/{id}/products/order";
const CATEGORY = "/api/v1/admin/categories/{id}";
/** What the home page shows of a category when she has not chosen. */
const HOME_DEFAULT = 8;

/** How many products are in another place than in the saved order. */
export const movedCount = (saved: { id: number }[], mine: { id: number }[]) =>
  mine.filter((item, index) => saved[index]?.id !== item.id).length;

/** The products of one category put in the order of its page (FR-008, FR-014). */
export function ArrangeProducts({ categoryId }: { categoryId: number }) {
  const t = useTranslations("dashboard.catalog.arrange");
  const tCategories = useTranslations("dashboard.catalog.categories");
  const { lang, num } = useLocale();
  const readOnly = useReadOnly();
  const api = useApi();
  const queryClient = useQueryClient();
  const toast = useToast();
  const router = useRouter();
  const nameOf = useProductName();
  const params = { params: { path: { id: categoryId } } };
  const order = api.useQuery("get", ORDER, params);
  const category = api.useQuery("get", CATEGORY, params);
  const choices = useCategoryChoices();
  const reorder = api.useMutation("put", ORDER);
  // The order moved into place and not saved yet.
  const [draft, setDraft] = useState<OrderedProduct[]>();
  const [search, setSearch] = useState("");
  useUnsavedWarning(draft !== undefined, t("leave"));

  const categoriesPath = `/${lang}/catalog/categories`;
  const name = category.data ? (lang === "ar" ? category.data.nameAr : category.data.nameEn) : "";
  const breadcrumbs = [
    { label: tCategories("title"), href: categoriesPath },
    ...(name ? [{ label: name, href: categoriesPath }] : []),
    { label: t("breadcrumb") },
  ];

  if ([order.error, category.error].some((error) => errorCode(error) === "CATEGORY_NOT_FOUND")) {
    return (
      <>
        <PageHeader title={t("metaTitle")} />
        <p className="text-body text-ink">{t("missing")}</p>
        <Button variant="secondary" href={categoriesPath} className="w-fit">
          {t("back")}
        </Button>
      </>
    );
  }
  if (order.isError || category.isError) {
    return (
      <>
        <PageHeader title={t("metaTitle")} breadcrumbs={breadcrumbs} />
        <LoadError
          onRetry={() => {
            void order.refetch();
            void category.refetch();
          }}
        />
      </>
    );
  }

  const saved = order.data;
  const shown = draft ?? saved ?? [];
  const text = search.trim().toLowerCase();
  const filtering = text !== "";
  const matching = filtering
    ? shown.filter((product) =>
        [product.nameAr, product.nameEn, product.slug].some((value) =>
          value?.toLowerCase().includes(text),
        ),
      )
    : shown;
  const onHome = category.data?.showOnHome ? (category.data.homeProductsCount ?? HOME_DEFAULT) : 0;
  const hasHidden = shown.some((product) => product.status !== "Active");

  function switchTo(id: string) {
    if (Number(id) === categoryId) return;
    if (draft && !window.confirm(t("leave"))) return;
    router.push(`/${lang}/catalog/arrange/${id}`);
  }

  async function save() {
    if (!draft) return;
    try {
      const next = await reorder.mutateAsync({
        ...params,
        body: { ids: draft.map(({ id }) => id) },
      });
      queryClient.setQueryData(api.queryOptions("get", ORDER, params).queryKey, next);
      setDraft(undefined);
      toast("success", t("order.saved"));
    } catch {
      // Shown above the grid.
    }
  }

  function discard() {
    setDraft(undefined);
    reorder.reset();
    void order.refetch();
  }

  const moved = draft && saved ? movedCount(saved, draft) : 0;

  return (
    <>
      <PageHeader
        title={name ? t("title", { name }) : t("metaTitle")}
        // The name comes after the first paint; one line keeps the page from moving.
        titleOneLine
        breadcrumbs={breadcrumbs}
        lead={
          readOnly
            ? t("leadReadOnly")
            : onHome
              ? t("lead", { count: num(onHome) })
              : t("leadNoHome")
        }
        // The lead and the picker hold their place while the category loads, so nothing moves.
        leadPending={!category.data}
        action={
          <Select
            label={t("category")}
            value={String(categoryId)}
            disabled={!choices}
            onChange={(event) => switchTo(event.target.value)}
            options={
              choices
                ? choices.map((choice) => ({ value: String(choice.id), label: choice.label }))
                : [{ value: String(categoryId), label: name }]
            }
            className="min-w-60"
          />
        }
      />

      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <TextField
          type="search"
          aria-label={t("search")}
          placeholder={t("searchPlaceholder")}
          iconStart="search"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          className="min-w-60 flex-1"
        />
        {saved ? (
          <p className="text-body-sm text-ink-muted">
            {t("count", { count: shown.length, shown: num(shown.length) })}
            {hasHidden && <> · {t("hiddenNote")}</>}
          </p>
        ) : (
          // Holds the count's place while the order loads.
          <p className="invisible text-body-sm" aria-hidden>
            {t("count", { count: 100, shown: num(100) })} · {t("hiddenNote")}
          </p>
        )}
      </div>

      <FormError error={reorder.error} />
      {filtering && !readOnly && shown.length > 1 && (
        <p className="text-body-sm text-ink-muted">{t("filteredNote")}</p>
      )}

      {!saved ? (
        <div
          className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4"
          role="status"
          aria-busy
          aria-label={t("loading")}
        >
          {[1, 2, 3, 4].map((key) => (
            <Skeleton key={key} className="aspect-3/4 rounded-md" />
          ))}
        </div>
      ) : saved.length === 0 ? (
        <div className="grid justify-items-center gap-4 rounded-md border border-dashed border-line-strong p-10 text-center">
          <Icon name="hanger" size={32} className="text-ink-muted" />
          <p className="text-body text-ink">{t("empty")}</p>
        </div>
      ) : matching.length === 0 ? (
        <p className="text-body text-ink-muted">{t("noMatch")}</p>
      ) : (
        <SortableGrid
          items={matching}
          label={t("gridLabel", { name })}
          nameOf={nameOf}
          // Only the whole list can be ordered: the API takes every product of the category.
          disabled={readOnly || filtering}
          divider={
            onHome && !filtering
              ? { after: onHome, label: t("homeLine", { count: num(onHome) }) }
              : undefined
          }
          onReorder={setDraft}
        >
          {(product) => <OrderedProductCard product={product} />}
        </SortableGrid>
      )}

      {draft && (
        <StickyBar
          dot="unsaved"
          text={t("order.changed", { count: moved, shown: num(moved) })}
          detail={t("order.detail")}
        >
          <Button variant="ghost" onClick={discard} disabled={reorder.isPending}>
            {t("order.discard")}
          </Button>
          <Button onClick={save} loading={reorder.isPending}>
            {t("order.save")}
          </Button>
        </StickyBar>
      )}
    </>
  );
}
