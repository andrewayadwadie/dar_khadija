"use client";

import { useApi } from "@dar-khadija/api-client";
import {
  Badge,
  Button,
  Chip,
  cx,
  Icon,
  IconButton,
  Skeleton,
  Switch,
  TextField,
  useLocale,
} from "@dar-khadija/ui";
import { useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { FormError } from "@/components/FormError";
import { LoadError } from "@/components/PageGuard";
import { PageHeader } from "@/components/PageHeader";
import { SortableTree } from "@/components/SortableTree";
import { useToast } from "@/components/ToastProvider";
import { useDialogState } from "@/lib/use-dialog-state";
import { useReadOnly } from "@/lib/write-access";
import { StickyBar } from "../../settings/store/SaveBar";
import { type CategoryNode, nameIn, toBody, toOrder, toValues } from "./category-form";
import { CategoryDrawer, type DrawerSubject } from "./CategoryDrawer";

const TREE = "/api/v1/admin/categories";

const chips = ["all", "home", "inactive"] as const;
type ChipName = (typeof chips)[number];

const everyCategory = (tree: CategoryNode[]) =>
  tree.flatMap((parent) => [parent, ...parent.children]);

const matchesChip = (chip: ChipName, node: CategoryNode) =>
  chip === "all" || (chip === "home" ? node.showOnHome : !node.isActive);

/** What the search and the chip leave: a parent stays when it or one of its children matches. */
function filterTree(tree: CategoryNode[], chip: ChipName, search: string): CategoryNode[] {
  const text = search.trim().toLowerCase();
  const matches = (node: CategoryNode) =>
    matchesChip(chip, node) &&
    (!text ||
      [node.nameAr, node.nameEn, node.slug].some((value) => value.toLowerCase().includes(text)));
  return tree.flatMap((parent) => {
    const children = parent.children.filter(matches);
    return matches(parent) || children.length > 0
      ? [
          {
            ...parent,
            children: matches(parent) && !text && chip === "all" ? parent.children : children,
          },
        ]
      : [];
  });
}

export function Categories() {
  const t = useTranslations("dashboard.catalog.categories");
  const { lang } = useLocale();
  const readOnly = useReadOnly();
  const api = useApi();
  const queryClient = useQueryClient();
  const toast = useToast();
  const tree = api.useQuery("get", TREE);
  const reorder = api.useMutation("put", "/api/v1/admin/categories/order");
  // The order dragged into place and not saved yet.
  const [draft, setDraft] = useState<CategoryNode[]>();
  const [chip, setChip] = useState<ChipName>("all");
  const [search, setSearch] = useState("");
  const drawer = useDialogState<DrawerSubject>();

  if (tree.isError) {
    return (
      <>
        <PageHeader title={t("title")} />
        <LoadError onRetry={() => void tree.refetch()} />
      </>
    );
  }

  const saved = tree.data;
  const shown = draft ?? saved ?? [];
  const filtering = chip !== "all" || search.trim() !== "";
  const all = everyCategory(saved ?? []);
  const counts: Record<ChipName, number> = {
    all: all.length,
    home: all.filter((node) => node.showOnHome).length,
    inactive: all.filter((node) => !node.isActive).length,
  };

  async function saveOrder() {
    if (!draft) return;
    try {
      const next = await reorder.mutateAsync({ body: toOrder(draft) });
      queryClient.setQueryData(api.queryOptions("get", TREE).queryKey, next);
      setDraft(undefined);
      toast("success", t("order.saved"));
    } catch {
      // Shown above the tree.
    }
  }

  function discard() {
    setDraft(undefined);
    reorder.reset();
    void tree.refetch();
  }

  return (
    <>
      <PageHeader
        title={t("title")}
        lead={readOnly ? t("leadReadOnly") : t("lead")}
        action={
          !readOnly && (
            <Button iconStart="plus" onClick={() => drawer.show({ kind: "new" })}>
              {t("new")}
            </Button>
          )
        }
      />

      <div className="flex flex-wrap items-center gap-3">
        <TextField
          type="search"
          aria-label={t("search")}
          placeholder={t("searchPlaceholder")}
          iconStart="search"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          className="min-w-60 flex-1"
        />
        <div role="group" aria-label={t("chipsLabel")} className="flex flex-wrap gap-2">
          {chips.map((name) => (
            <Chip
              key={name}
              selected={chip === name}
              aria-pressed={chip === name}
              onClick={() => setChip(name)}
              className="px-4"
            >
              {t(`chips.${name}`)} <Count value={saved ? counts[name] : undefined} />
            </Chip>
          ))}
        </div>
      </div>

      <FormError error={reorder.error} />
      {filtering && !readOnly && saved && saved.length > 0 && (
        <p className="text-body-sm text-ink-muted">{t("filteredNote")}</p>
      )}

      {!saved ? (
        <div role="status" className="grid gap-2" aria-busy aria-label={t("loading")}>
          {[1, 2, 3, 4].map((key) => (
            <Skeleton key={key} className="h-17 rounded-md" />
          ))}
        </div>
      ) : saved.length === 0 ? (
        <div className="grid justify-items-center gap-4 rounded-md border border-dashed border-line-strong p-10 text-center">
          <Icon name="hanger" size={32} className="text-ink-muted" />
          <p className="text-body text-ink">{t("empty")}</p>
        </div>
      ) : (
        <CategoryTree
          tree={filtering ? filterTree(shown, chip, search) : shown}
          // Only the whole tree can be ordered: a filtered one leaves categories out.
          disabled={readOnly || filtering}
          onReorder={setDraft}
          onEdit={(node) => drawer.show({ kind: "edit", node })}
          onAddChild={(parent) => drawer.show({ kind: "new", parentId: parent.id })}
          lang={lang}
        />
      )}
      {filtering && saved && saved.length > 0 && filterTree(shown, chip, search).length === 0 && (
        <p className="text-body text-ink-muted">{t("noMatch")}</p>
      )}

      {draft && (
        <StickyBar dot="unsaved" text={t("order.changed")} detail={t("order.detail")}>
          <Button variant="ghost" onClick={discard} disabled={reorder.isPending}>
            {t("order.discard")}
          </Button>
          <Button onClick={saveOrder} loading={reorder.isPending}>
            {t("order.save")}
          </Button>
        </StickyBar>
      )}

      {drawer.subject && (
        <CategoryDrawer
          key={drawer.visit}
          subject={drawer.subject}
          dialog={drawer}
          tree={saved ?? []}
        />
      )}
    </>
  );
}

function Count({ value }: { value?: number }) {
  const { num } = useLocale();
  return value === undefined ? null : <span className="tabular-nums">{num(value)}</span>;
}

function CategoryTree({
  tree,
  disabled,
  onReorder,
  onEdit,
  onAddChild,
  lang,
}: {
  tree: CategoryNode[];
  disabled: boolean;
  onReorder: (tree: CategoryNode[]) => void;
  onEdit: (node: CategoryNode) => void;
  onAddChild: (parent: CategoryNode) => void;
  lang: string;
}) {
  const t = useTranslations("dashboard.catalog.categories");
  return (
    <SortableTree
      items={tree}
      label={t("treeLabel")}
      nameOf={(node) => nameIn(lang, node)}
      onReorder={onReorder}
      disabled={disabled}
    >
      {(node, { depth }) => (
        <CategoryRow
          node={node}
          depth={depth}
          onEdit={() => onEdit(node)}
          onAddChild={() => onAddChild(node)}
        />
      )}
    </SortableTree>
  );
}

function CategoryRow({
  node,
  depth,
  onEdit,
  onAddChild,
}: {
  node: CategoryNode;
  depth: number;
  onEdit: () => void;
  onAddChild: () => void;
}) {
  const t = useTranslations("dashboard.catalog.categories");
  const { lang, num } = useLocale();
  const readOnly = useReadOnly();
  const name = nameIn(lang, node);
  const other = lang === "ar" ? node.nameEn : node.nameAr;

  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
      <span
        className={cx(
          "grid size-12 flex-none place-items-center overflow-hidden rounded-pill bg-surface-brand text-ink-muted",
          depth > 0 && "size-10",
        )}
        aria-hidden
      >
        {node.imageUrl ? (
          // eslint-disable-next-line @next/next/no-img-element -- a small thumbnail from the image store
          <img src={node.imageUrl} alt="" className="size-full object-cover" />
        ) : (
          <Icon name="hanger" size={18} />
        )}
      </span>
      <div className="grid min-w-0 flex-1 grid-cols-1 gap-0.5">
        <button
          type="button"
          onClick={onEdit}
          aria-label={t(readOnly ? "view" : "edit", { name })}
          className="w-fit text-start text-label text-ink-heading underline-offset-4 hover:underline"
        >
          {name}
        </button>
        <span className="truncate text-body-sm text-ink-muted">
          <span dir="ltr">/{node.slug}</span>
          {" · "}
          <span lang={lang === "ar" ? "en" : "ar"}>{other}</span>
        </span>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {node.showOnHome && <Badge tone="brand">{t("onHome")}</Badge>}
        {!node.isActive && <Badge tone="neutral">{t("inactive")}</Badge>}
        <span className="text-body-sm text-ink-muted tabular-nums">
          {t("products", { count: node.productCount, shown: num(node.productCount) })}
        </span>
      </div>
      <div className="flex flex-wrap items-center gap-1">
        <ActiveSwitch node={node} />
        {!readOnly && depth === 0 && (
          <IconButton icon="plus" label={t("addChild", { name })} onClick={onAddChild} />
        )}
        {node.productCount > 1 && (
          <Button variant="link" href={`/${lang}/catalog/arrange/${node.id}`} className="px-2">
            {t("arrange")}
          </Button>
        )}
      </div>
    </div>
  );
}

/** On and off from the row: the API takes the whole category, so it is read first. */
function ActiveSwitch({ node }: { node: CategoryNode }) {
  const t = useTranslations("dashboard.catalog.categories");
  const { lang } = useLocale();
  const readOnly = useReadOnly();
  const api = useApi();
  const queryClient = useQueryClient();
  const toast = useToast();
  const update = api.useMutation("put", "/api/v1/admin/categories/{id}");
  const [error, setError] = useState(false);
  const name = nameIn(lang, node);

  async function toggle(isActive: boolean) {
    setError(false);
    try {
      const params = { path: { id: node.id } };
      const view = await queryClient.fetchQuery(
        api.queryOptions("get", "/api/v1/admin/categories/{id}", { params }),
      );
      await update.mutateAsync({ params, body: toBody({ ...toValues(view), isActive }) });
      toast("success", t(isActive ? "activated" : "deactivated", { name }));
      void queryClient.invalidateQueries({ queryKey: ["get", TREE] });
    } catch {
      setError(true);
      toast("danger", t("activeFailed", { name }));
    }
  }

  return (
    <Switch
      label={<span className="sr-only">{t("activeLabel", { name })}</span>}
      checked={node.isActive}
      disabled={readOnly || update.isPending}
      aria-invalid={error || undefined}
      onChange={(event) => void toggle(event.target.checked)}
    />
  );
}
