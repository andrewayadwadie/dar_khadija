"use client";

import { useApi } from "@dar-khadija/api-client";
import { Button, Icon, IconButton, Skeleton, useLocale } from "@dar-khadija/ui";
import { useQueryClient } from "@tanstack/react-query";
import { Trophy, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { type OrderedProduct, OrderedProductCard } from "@/components/catalog/OrderedProductCard";
import { FormError } from "@/components/FormError";
import { LoadError } from "@/components/PageGuard";
import { PageHeader } from "@/components/PageHeader";
import { SortableGrid } from "@/components/SortableGrid";
import { useToast } from "@/components/ToastProvider";
import { useUnsavedWarning } from "@/lib/use-settings-form";
import { useReadOnly } from "@/lib/write-access";
import { StickyBar } from "../../settings/store/SaveBar";
import { movedCount } from "../arrange/[categoryId]/ArrangeProducts";
import { filtersPath } from "../products/filters";
import { useCategoryChoices, useProductName } from "../products/products";

const ORDER = "/api/v1/admin/best-sellers/order";
/** How many best sellers the home page shows. */
export const BEST_SELLERS_ON_HOME = 8;

/** The best sellers, from any category, in their own order (FR-007, FR-015). */
export function BestSellers() {
  const t = useTranslations("dashboard.catalog.bestSellers");
  const tArrange = useTranslations("dashboard.catalog.arrange");
  const { lang, num } = useLocale();
  const readOnly = useReadOnly();
  const api = useApi();
  const queryClient = useQueryClient();
  const toast = useToast();
  const nameOf = useProductName();
  const order = api.useQuery("get", ORDER);
  const choices = useCategoryChoices();
  const reorder = api.useMutation("put", ORDER);
  const unflag = api.useMutation("patch", "/api/v1/admin/products/{id}/best-seller");
  const [draft, setDraft] = useState<OrderedProduct[]>();
  useUnsavedWarning(draft !== undefined, t("leave"));

  if (order.isError) {
    return (
      <>
        <PageHeader title={t("title")} />
        <LoadError onRetry={() => void order.refetch()} />
      </>
    );
  }

  const saved = order.data;
  const shown = draft ?? saved ?? [];
  const queryKey = api.queryOptions("get", ORDER).queryKey;
  const categoryOf = (product: OrderedProduct) =>
    choices?.find((choice) => choice.id === product.categoryId)?.label;

  async function save() {
    if (!draft) return;
    try {
      const next = await reorder.mutateAsync({ body: { ids: draft.map(({ id }) => id) } });
      queryClient.setQueryData(queryKey, next);
      setDraft(undefined);
      toast("success", tArrange("order.saved"));
    } catch {
      // Shown above the grid.
    }
  }

  function discard() {
    setDraft(undefined);
    reorder.reset();
    void order.refetch();
  }

  /** Takes the flag off at once; the rest of an unsaved order stays as she moved it. */
  async function remove(product: OrderedProduct) {
    const name = nameOf(product);
    try {
      await unflag.mutateAsync({
        params: { path: { id: product.id } },
        body: { isBestSeller: false },
      });
      const without = (list: OrderedProduct[]) => list.filter(({ id }) => id !== product.id);
      queryClient.setQueryData<OrderedProduct[]>(queryKey, (now) => now && without(now));
      setDraft((now) => now && without(now));
      void queryClient.invalidateQueries({ queryKey: ["get", "/api/v1/admin/products"] });
      toast("success", t("removed", { name }));
    } catch {
      toast("danger", t("removeFailed", { name }));
    }
  }

  const moved = draft && saved ? movedCount(saved, draft) : 0;
  const addPath = filtersPath(`/${lang}/catalog/products`, { bestSeller: false, page: 1 });

  return (
    <>
      <PageHeader
        title={t("title")}
        lead={readOnly ? t("leadReadOnly") : t("lead", { count: num(BEST_SELLERS_ON_HOME) })}
        action={
          !readOnly && (
            <Button variant="secondary" iconStart="plus" href={addPath}>
              {t("add")}
            </Button>
          )
        }
      />
      {!readOnly && <p className="text-body-sm text-ink-muted">{t("addNote")}</p>}

      <FormError error={reorder.error} />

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
      ) : shown.length === 0 ? (
        <div className="grid justify-items-center gap-4 rounded-md border border-dashed border-line-strong p-10 text-center">
          <Icon name={Trophy} size={32} className="text-ink-muted" />
          <p className="text-body text-ink">{t("empty")}</p>
        </div>
      ) : (
        <SortableGrid
          items={shown}
          label={t("gridLabel")}
          nameOf={nameOf}
          disabled={readOnly}
          divider={{
            after: BEST_SELLERS_ON_HOME,
            label: t("homeLine", { count: num(BEST_SELLERS_ON_HOME) }),
          }}
          onReorder={setDraft}
          actions={
            readOnly
              ? undefined
              : (product) => (
                  <IconButton
                    icon={X}
                    size="sm"
                    label={t("remove", { name: nameOf(product) })}
                    disabled={unflag.isPending}
                    onClick={() => void remove(product)}
                  />
                )
          }
        >
          {(product) => <OrderedProductCard product={product} detail={categoryOf(product)} />}
        </SortableGrid>
      )}

      {draft && (
        <StickyBar
          dot="unsaved"
          text={tArrange("order.changed", { count: moved, shown: num(moved) })}
          detail={tArrange("order.detail")}
        >
          <Button variant="ghost" onClick={discard} disabled={reorder.isPending}>
            {tArrange("order.discard")}
          </Button>
          <Button onClick={save} loading={reorder.isPending}>
            {tArrange("order.save")}
          </Button>
        </StickyBar>
      )}
    </>
  );
}
