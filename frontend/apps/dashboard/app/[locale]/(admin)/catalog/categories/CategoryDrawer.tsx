"use client";

import { ApiError, useApi } from "@dar-khadija/api-client";
import {
  AlertPanel,
  Button,
  Drawer,
  IconButton,
  Modal,
  QuantityStepper,
  Select,
  Skeleton,
  Switch,
  TextArea,
  TextField,
  useLocale,
} from "@dar-khadija/ui";
import { zodResolver } from "@hookform/resolvers/zod";
import { useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { FormError } from "@/components/FormError";
import { ImageField } from "@/components/ImageField";
import { LoadError } from "@/components/PageGuard";
import { SlugField } from "@/components/SlugField";
import { useToast } from "@/components/ToastProvider";
import { storefrontUrl } from "@/lib/storefront";
import { errorCode } from "@/lib/use-error-text";
import type { OpenDialog } from "@/lib/use-dialog-state";
import { useReadOnly } from "@/lib/write-access";
import {
  type CategoryNode,
  type CategoryValues,
  type CategoryView,
  categorySchema,
  emptyValues,
  LIMITS,
  nameIn,
  toBody,
  toValues,
} from "./category-form";

const FORM = "category-form";
const TREE = "/api/v1/admin/categories";
const ONE = "/api/v1/admin/categories/{id}";

/** What the drawer is about: a new category (maybe under a parent), or one from the tree. */
export type DrawerSubject =
  { kind: "new"; parentId?: number } | { kind: "edit"; node: CategoryNode };

export function CategoryDrawer({
  subject,
  dialog,
  tree,
}: {
  subject: DrawerSubject;
  dialog: OpenDialog;
  tree: CategoryNode[];
}) {
  const t = useTranslations("dashboard.catalog.categories.form");
  const { t: ui, lang } = useLocale();
  const editing = subject.kind === "edit" ? subject.node : undefined;
  const view = useApi().useQuery(
    "get",
    ONE,
    { params: { path: { id: editing?.id ?? 0 } } },
    { enabled: editing !== undefined },
  );
  const title = editing ? t("editTitle", { name: nameIn(lang, editing) }) : t("newTitle");

  return (
    <Drawer open={dialog.open} onClose={dialog.close} label={title} className="sm:max-w-130!">
      <div className="flex flex-none items-center justify-between gap-4 border-b border-line px-6 py-4.5">
        <h2 className="font-display text-heading-3 text-ink-heading">{title}</h2>
        <IconButton icon="close" variant="quiet" label={ui("close")} onClick={dialog.close} />
      </div>
      {editing && view.isError ? (
        <div className="p-6">
          <LoadError onRetry={() => void view.refetch()} />
        </div>
      ) : editing && !view.data ? (
        <div className="grid gap-4 p-6" aria-busy>
          <Skeleton className="h-12" />
          <Skeleton className="h-12" />
          <Skeleton className="h-28" />
        </div>
      ) : (
        <CategoryForm
          key={editing ? `edit-${editing.id}` : "new"}
          view={view.data}
          node={editing}
          parentId={subject.kind === "new" ? subject.parentId : undefined}
          tree={tree}
          onDone={dialog.close}
        />
      )}
    </Drawer>
  );
}

function CategoryForm({
  view,
  node,
  parentId,
  tree,
  onDone,
}: {
  view?: CategoryView;
  node?: CategoryNode;
  parentId?: number;
  tree: CategoryNode[];
  onDone: () => void;
}) {
  const t = useTranslations("dashboard.catalog.categories.form");
  const tCommon = useTranslations("dashboard.common");
  const { lang, num } = useLocale();
  const toast = useToast();
  const readOnly = useReadOnly();
  const api = useApi();
  const create = api.useMutation("post", TREE);
  const update = api.useMutation("put", ONE);
  const remove = api.useMutation("delete", ONE);
  const [confirming, setConfirming] = useState(false);
  const [refused, setRefused] = useState(false);

  const form = useForm<CategoryValues>({
    resolver: zodResolver(categorySchema(t)),
    defaultValues: view ? toValues(view) : emptyValues(parentId),
  });
  const { errors } = form.formState;
  const showOnHome = useWatch({ control: form.control, name: "showOnHome" });
  const slug = useWatch({ control: form.control, name: "slug" });

  const productCount = node?.productCount ?? 0;
  const hasChildren = (node?.children.length ?? 0) > 0;
  const blocked = productCount > 0 || hasChildren || refused;
  // Only a main category can be a parent, and never the category itself.
  const parents = tree.filter((parent) => parent.id !== node?.id);
  const pending = create.isPending || update.isPending;
  const error = create.error ?? update.error ?? (refused ? null : remove.error);

  const queryClient = useQueryClient();
  const refresh = () => void queryClient.invalidateQueries({ queryKey: ["get", TREE] });

  /** The API names what it refused; the matching field says so. */
  function showRefusal(failure: unknown) {
    if (!(failure instanceof ApiError)) return;
    if (failure.code === "SLUG_TAKEN") form.setError("slug", { message: t("slugTaken") });
    for (const [field, messages] of Object.entries(failure.errors ?? {})) {
      if (field in form.getValues()) {
        form.setError(field as keyof CategoryValues, { message: messages[0] });
      }
    }
  }

  async function save(values: CategoryValues) {
    try {
      if (view) {
        await update.mutateAsync({ params: { path: { id: view.id } }, body: toBody(values) });
        toast("success", t("saved"));
      } else {
        await create.mutateAsync({ body: toBody(values) });
        toast("success", t("created"));
      }
      refresh();
      onDone();
    } catch (failure) {
      showRefusal(failure);
    }
  }

  async function deactivate() {
    if (!view) return;
    try {
      await update.mutateAsync({
        params: { path: { id: view.id } },
        body: toBody({ ...toValues(view), isActive: false }),
      });
      toast("success", t("deactivated", { name: nameIn(lang, view) }));
      refresh();
      onDone();
    } catch {
      // Shown above the form.
    }
  }

  async function erase() {
    if (!view) return;
    try {
      await remove.mutateAsync({ params: { path: { id: view.id } } });
      setConfirming(false);
      toast("success", t("deleted"));
      refresh();
      onDone();
    } catch (failure) {
      setConfirming(false);
      // Products may have been added since the tree was read.
      if (errorCode(failure) === "CATEGORY_HAS_PRODUCTS") setRefused(true);
    }
  }

  const field = (name: keyof CategoryValues) => ({
    ...form.register(name),
    error: errors[name]?.message,
    readOnly,
  });

  return (
    <>
      <form
        id={FORM}
        noValidate
        onSubmit={form.handleSubmit(save)}
        className="grid min-h-0 flex-1 content-start gap-5 overflow-y-auto overscroll-contain p-6"
      >
        <FormError error={error} />
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField
            {...field("nameAr")}
            label={t("nameAr")}
            lang="ar"
            dir="rtl"
            maxLength={LIMITS.name}
          />
          <TextField
            {...field("nameEn")}
            label={t("nameEn")}
            lang="en"
            dir="ltr"
            maxLength={LIMITS.name}
          />
        </div>
        <SlugField
          {...form.register("slug")}
          readOnly={readOnly}
          error={errors.slug?.message}
          maxLength={LIMITS.name}
          prefix={`${storefrontUrl.replace(/^https?:\/\//, "")}/${lang}/c/`}
          label={t("slug")}
          hint={view ? (slug === view.slug ? t("slugHint") : t("slugChanged")) : t("slugNew")}
        />
        <Select
          {...form.register("parentId")}
          label={t("parent")}
          hint={hasChildren ? t("parentLocked") : t("parentHint")}
          error={errors.parentId?.message}
          disabled={readOnly || hasChildren}
          options={[
            { value: "", label: t("noParent") },
            ...parents.map((parent) => ({ value: String(parent.id), label: nameIn(lang, parent) })),
          ]}
        />
        <div className="grid gap-4 sm:grid-cols-2">
          <TextArea
            {...field("descriptionAr")}
            label={t("descriptionAr")}
            lang="ar"
            dir="rtl"
            rows={3}
            maxLength={LIMITS.description}
          />
          <TextArea
            {...field("descriptionEn")}
            label={t("descriptionEn")}
            lang="en"
            dir="ltr"
            rows={3}
            maxLength={LIMITS.description}
          />
        </div>
        <div className="grid items-end gap-4 sm:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
          <Controller
            control={form.control}
            name="imageUrl"
            render={({ field: image }) => (
              <ImageField
                label={t("image")}
                hint={t("imageHint")}
                value={image.value}
                onChange={(url) => image.onChange(url)}
                readOnly={readOnly}
              />
            )}
          />
          <Controller
            control={form.control}
            name="bannerImageUrl"
            render={({ field: banner }) => (
              <ImageField
                label={t("banner")}
                hint={t("bannerHint")}
                value={banner.value}
                onChange={(url) => banner.onChange(url)}
                readOnly={readOnly}
              />
            )}
          />
        </div>
        <div className="grid gap-4 rounded-md bg-surface-brand p-4">
          <Switch
            {...form.register("showOnHome")}
            label={t("showOnHome")}
            description={t("showOnHomeHint")}
            disabled={readOnly}
          />
          {showOnHome && (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <span id="home-count" className="text-label text-ink">
                {t("homeCount")}
              </span>
              <Controller
                control={form.control}
                name="homeProductsCount"
                render={({ field: count }) => (
                  <QuantityStepper
                    value={count.value}
                    onChange={count.onChange}
                    min={LIMITS.homeMin}
                    max={LIMITS.homeMax}
                    size="sm"
                    label={t("homeCount")}
                  />
                )}
              />
            </div>
          )}
          <Switch
            {...form.register("isActive")}
            label={t("isActive")}
            description={t("isActiveHint")}
            disabled={readOnly}
          />
        </div>
        <details className="group border-t border-line pt-4">
          <summary className="flex min-h-11 cursor-pointer items-center text-label text-ink">
            {t("seo")}
          </summary>
          <div className="mt-3 grid gap-4 sm:grid-cols-2">
            <TextField
              {...field("seoTitleAr")}
              label={t("seoTitleAr")}
              lang="ar"
              dir="rtl"
              maxLength={LIMITS.seoTitle}
            />
            <TextField
              {...field("seoTitleEn")}
              label={t("seoTitleEn")}
              lang="en"
              dir="ltr"
              maxLength={LIMITS.seoTitle}
            />
            <TextArea
              {...field("seoDescriptionAr")}
              label={t("seoDescriptionAr")}
              lang="ar"
              dir="rtl"
              rows={2}
              maxLength={LIMITS.seoDescription}
            />
            <TextArea
              {...field("seoDescriptionEn")}
              label={t("seoDescriptionEn")}
              lang="en"
              dir="ltr"
              rows={2}
              maxLength={LIMITS.seoDescription}
            />
          </div>
        </details>
        {view && !readOnly && blocked && (
          <AlertPanel
            role="status"
            tone="warning"
            action={
              view.isActive && (
                <Button variant="outline" size="sm" loading={update.isPending} onClick={deactivate}>
                  {t("deactivate")}
                </Button>
              )
            }
          >
            {hasChildren
              ? t("hasChildren")
              : t("hasProducts", { count: productCount, shown: num(productCount) })}
          </AlertPanel>
        )}
      </form>
      {!readOnly && (
        <div className="flex flex-none flex-wrap items-center gap-3 border-t border-line px-6 py-4">
          <Button type="submit" form={FORM} loading={pending}>
            {view ? t("save") : t("create")}
          </Button>
          <Button variant="ghost" onClick={onDone}>
            {tCommon("cancel")}
          </Button>
          {view && (
            <Button
              variant="ghost"
              iconStart="trash"
              className="ms-auto text-danger"
              disabled={blocked}
              onClick={() => setConfirming(true)}
            >
              {t("delete")}
            </Button>
          )}
        </div>
      )}
      {view && (
        <Modal
          open={confirming}
          onClose={() => setConfirming(false)}
          title={t("confirmTitle", { name: nameIn(lang, view) })}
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
    </>
  );
}
