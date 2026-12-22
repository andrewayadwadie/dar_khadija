"use client";

import { ApiError, useApi } from "@dar-khadija/api-client";
import {
  AlertPanel,
  Button,
  Chip,
  cx,
  Icon,
  IconButton,
  Modal,
  Skeleton,
  Switch,
  TextField,
  useLocale,
} from "@dar-khadija/ui";
import { useQueryClient } from "@tanstack/react-query";
import { Eye, Pencil } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { FormError } from "@/components/FormError";
import { LoadError } from "@/components/PageGuard";
import { PageHeader } from "@/components/PageHeader";
import { SortableList } from "@/components/SortableList";
import { useToast } from "@/components/ToastProvider";
import { useDialogState } from "@/lib/use-dialog-state";
import { useReadOnly } from "@/lib/write-access";
import { StickyBar } from "../../settings/store/SaveBar";
import { KindTabs, LIST } from "./KindTabs";
import { LookupDrawer, type LookupSubject } from "./LookupDrawer";
import {
  type Kind,
  type LookupView,
  lookupName,
  matches,
  otherName,
  SIZE_GROUPS,
  type SizeGroup,
  toBody,
  toValues,
} from "./lookup-form";

const ORDER = "/api/v1/admin/lookups/{kind}/order";
const ONE = "/api/v1/admin/lookups/{kind}/{id}";

const chips = ["all", "active", "inactive"] as const;
type ChipName = (typeof chips)[number];

const inChip = (chip: ChipName, item: LookupView) =>
  chip === "all" || (chip === "active" ? item.isActive : !item.isActive);

/** The columns of a row and of the header above them, from md up. Sizes have no second name. */
const columns = (kind: Kind) =>
  kind === "sizes"
    ? "md:grid md:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1.2fr)_auto]"
    : "md:grid md:grid-cols-[minmax(0,1.4fr)_minmax(0,1.2fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(0,1.2fr)_auto]";

/** Sizes are put in order within their group; the other lists as a whole. */
const groupsOf = (kind: Kind, items: LookupView[]): { group?: SizeGroup; items: LookupView[] }[] =>
  kind === "sizes"
    ? SIZE_GROUPS.map((group) => ({ group, items: items.filter((item) => item.group === group) }))
    : [{ items }];

export function Lookups({ kind }: { kind: Kind }) {
  const t = useTranslations("dashboard.catalog.lookups");
  const { lang } = useLocale();
  const readOnly = useReadOnly();
  const api = useApi();
  const queryClient = useQueryClient();
  const toast = useToast();
  const params = { params: { path: { kind } } };
  const list = api.useQuery("get", LIST, params);
  const reorder = api.useMutation("put", ORDER);
  const update = api.useMutation("put", ONE);
  const remove = api.useMutation("delete", ONE);
  // The order dragged into place and not saved yet.
  const [draft, setDraft] = useState<LookupView[]>();
  const [chip, setChip] = useState<ChipName>("all");
  const [search, setSearch] = useState("");
  // The item she tried to delete while products hold it.
  const [inUse, setInUse] = useState<{ item: LookupView; count: number }>();
  const [confirming, setConfirming] = useState<LookupView>();
  const drawer = useDialogState<LookupSubject>();
  const kindText = (key: "tab" | "new" | "orderNote" | "empty") => t(`kinds.${kind}.${key}`);

  const header = (
    <>
      <PageHeader
        title={t("title")}
        lead={readOnly ? t("leadReadOnly") : t("lead")}
        action={
          !readOnly && (
            <Button iconStart="plus" onClick={() => drawer.show({ kind: "new" })}>
              {kindText("new")}
            </Button>
          )
        }
      />
      <KindTabs current={kind} />
    </>
  );

  if (list.isError) {
    return (
      <>
        {header}
        <LoadError onRetry={() => void list.refetch()} />
      </>
    );
  }

  const saved = list.data;
  const shown = draft ?? saved ?? [];
  const filtering = chip !== "all" || search.trim() !== "";
  const visible = shown.filter((item) => inChip(chip, item) && matches(item, search));
  const counts: Record<ChipName, number> = {
    all: saved?.length ?? 0,
    active: saved?.filter((item) => item.isActive).length ?? 0,
    inactive: saved?.filter((item) => !item.isActive).length ?? 0,
  };
  const refresh = () => void queryClient.invalidateQueries({ queryKey: ["get", LIST] });

  async function saveOrder() {
    if (!draft || !saved) return;
    try {
      // One call per list that moved: for sizes, each group on its own.
      const before = groupsOf(kind, saved);
      for (const [at, { items }] of groupsOf(kind, draft).entries()) {
        const ids = items.map((item) => item.id);
        if (ids.join() === before[at]?.items.map((item) => item.id).join()) continue;
        const next = await reorder.mutateAsync({ ...params, body: { ids } });
        queryClient.setQueryData(api.queryOptions("get", LIST, params).queryKey, next);
      }
      setDraft(undefined);
      toast("success", t("order.saved"));
    } catch {
      // Shown above the list.
    }
  }

  function discard() {
    setDraft(undefined);
    reorder.reset();
    void list.refetch();
  }

  function moved(group: SizeGroup | undefined, items: LookupView[]) {
    if (group === undefined) return setDraft(items);
    // The other groups stay where they are.
    setDraft(groupsOf(kind, shown).flatMap((each) => (each.group === group ? items : each.items)));
  }

  async function setActive(item: LookupView, isActive: boolean) {
    const name = lookupName(lang, item);
    try {
      await update.mutateAsync({
        params: { path: { kind, id: item.id } },
        body: toBody(kind, { ...toValues(item), isActive }),
      });
      toast("success", t(isActive ? "activated" : "deactivated", { name }));
      if (!isActive && inUse?.item.id === item.id) setInUse(undefined);
      refresh();
    } catch {
      toast("danger", t("activeFailed", { name }));
    }
  }

  function askToDelete(item: LookupView) {
    remove.reset();
    if (item.productCount > 0) {
      setInUse({ item, count: item.productCount });
    } else {
      setInUse(undefined);
      setConfirming(item);
    }
  }

  async function erase() {
    if (!confirming) return;
    const item = confirming;
    try {
      await remove.mutateAsync({ params: { path: { kind, id: item.id } } });
      setConfirming(undefined);
      toast("success", t("deleted", { name: lookupName(lang, item) }));
      refresh();
    } catch (failure) {
      setConfirming(undefined);
      // Products may have taken it since the list was read.
      if (failure instanceof ApiError && failure.code === "LOOKUP_IN_USE") {
        remove.reset();
        setInUse({ item, count: failure.productCount ?? 1 });
        refresh();
      }
    }
  }

  return (
    <>
      {header}

      <div className="flex flex-wrap items-center gap-3">
        <TextField
          type="search"
          aria-label={t("search", { kind: kindText("tab") })}
          placeholder={t("search", { kind: kindText("tab") })}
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
        <p className="flex items-center gap-2 text-body-sm text-ink-muted lg:ms-auto">
          <Icon name="info" size={18} />
          {kindText("orderNote")}
        </p>
      </div>

      <FormError error={reorder.error ?? update.error ?? remove.error} />
      {inUse && !readOnly && (
        <InUse
          name={lookupName(lang, inUse.item)}
          count={inUse.count}
          kind={kind}
          active={inUse.item.isActive}
          pending={update.isPending}
          onDeactivate={() => void setActive(inUse.item, false)}
          onClose={() => setInUse(undefined)}
        />
      )}
      {filtering && !readOnly && saved && saved.length > 0 && (
        <p className="text-body-sm text-ink-muted">{t("filteredNote")}</p>
      )}

      {!saved ? (
        <div role="status" className="grid gap-2" aria-busy aria-label={t("loading")}>
          {[1, 2, 3, 4].map((key) => (
            <Skeleton key={key} className="h-16 rounded-md" />
          ))}
        </div>
      ) : saved.length === 0 ? (
        <div className="grid justify-items-center gap-4 rounded-md border border-dashed border-line-strong p-10 text-center">
          <Icon name="hanger" size={32} className="text-ink-muted" />
          <p className="text-body text-ink">{kindText("empty")}</p>
        </div>
      ) : (
        groupsOf(kind, filtering ? visible : shown).map(({ group, items }) => (
          <section
            key={group ?? "all"}
            aria-labelledby={group && `group-${group}`}
            className="grid gap-2"
          >
            {group && (
              <h2 id={`group-${group}`} className="text-heading-4 text-ink-heading">
                {t(`groups.${group}`)}
              </h2>
            )}
            {items.length === 0 ? (
              <p className="text-body text-ink-muted">
                {filtering ? t("noMatch") : t("emptyGroup")}
              </p>
            ) : (
              <div className="overflow-hidden rounded-lg border border-line bg-surface-raised">
                <HeaderRow kind={kind} />
                <SortableList
                  items={items}
                  look="lines"
                  label={group ? t(`groups.${group}`) : kindText("tab")}
                  nameOf={(item) => lookupName(lang, item)}
                  // Only a whole list can be ordered: a filtered one leaves items out.
                  disabled={readOnly || filtering}
                  onReorder={(next) => moved(group, next)}
                >
                  {(item) => (
                    <Row
                      kind={kind}
                      item={item}
                      warned={inUse?.item.id === item.id}
                      onEdit={() => drawer.show({ kind: "edit", item })}
                      onDelete={() => askToDelete(item)}
                      onActive={(isActive) => void setActive(item, isActive)}
                      pending={update.isPending}
                    />
                  )}
                </SortableList>
              </div>
            )}
          </section>
        ))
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
        <LookupDrawer
          key={drawer.visit}
          lookupKind={kind}
          subject={drawer.subject}
          dialog={drawer}
          items={saved ?? []}
        />
      )}

      <Modal
        open={confirming !== undefined}
        onClose={() => setConfirming(undefined)}
        title={t("confirmTitle", { name: confirming ? lookupName(lang, confirming) : "" })}
        footer={
          <>
            <Button loading={remove.isPending} onClick={erase}>
              {t("delete")}
            </Button>
            <Button variant="ghost" onClick={() => setConfirming(undefined)}>
              {t("cancel")}
            </Button>
          </>
        }
      >
        <p className="text-body text-ink">{t("confirmLead")}</p>
      </Modal>
    </>
  );
}

function Count({ value }: { value?: number }) {
  const { num } = useLocale();
  return value === undefined ? null : <span className="tabular-nums">{num(value)}</span>;
}

/** "Can't delete: N products use it", with turning it off as the way out. */
function InUse({
  name,
  count,
  kind,
  active,
  pending,
  onDeactivate,
  onClose,
}: {
  name: string;
  count: number;
  kind: Kind;
  active: boolean;
  pending: boolean;
  onDeactivate: () => void;
  onClose: () => void;
}) {
  const t = useTranslations("dashboard.catalog.lookups");
  const { num } = useLocale();
  return (
    <AlertPanel
      role="alert"
      tone="danger"
      title={t("inUse.title", { name })}
      onClose={onClose}
      closeLabel={t("inUse.close")}
      action={
        active && (
          <Button variant="secondary" size="sm" loading={pending} onClick={onDeactivate}>
            {t(`kinds.${kind}.deactivate`)}
          </Button>
        )
      }
    >
      {t(active ? "inUse.lead" : "inUse.leadInactive", { count, shown: num(count) })}
    </AlertPanel>
  );
}

function HeaderRow({ kind }: { kind: Kind }) {
  const t = useTranslations("dashboard.catalog.lookups.columns");
  const third = kind === "colors" ? "hex" : kind === "age-groups" ? "ages" : "slug";
  return (
    <div
      aria-hidden
      className={cx(
        "hidden gap-4 border-b border-line bg-surface-sunken py-3 ps-15 pe-4 text-label text-ink-muted",
        columns(kind),
      )}
    >
      {kind === "sizes" ? (
        <>
          <span>{t("code")}</span>
          <span>{t("usedIn")}</span>
          <span>{t("status")}</span>
        </>
      ) : (
        <>
          <span>{t("name")}</span>
          <span>{t("other")}</span>
          <span>{t(third)}</span>
          <span>{t("usedIn")}</span>
          <span>{t("status")}</span>
        </>
      )}
      <span className="w-23" />
    </div>
  );
}

function Row({
  kind,
  item,
  warned,
  pending,
  onEdit,
  onDelete,
  onActive,
}: {
  kind: Kind;
  item: LookupView;
  warned: boolean;
  pending: boolean;
  onEdit: () => void;
  onDelete: () => void;
  onActive: (isActive: boolean) => void;
}) {
  const t = useTranslations("dashboard.catalog.lookups");
  const { lang, num } = useLocale();
  const readOnly = useReadOnly();
  const name = lookupName(lang, item);
  const other = otherName(lang, item);

  return (
    <div
      className={cx(
        "-my-3 flex flex-wrap items-center gap-x-4 gap-y-2 py-3 pe-4",
        warned && "bg-danger-soft",
        columns(kind),
      )}
    >
      <span className="flex min-w-0 items-center gap-3 max-md:basis-full">
        {item.hex && (
          <span
            aria-hidden
            style={{ background: item.hex }}
            className="size-8 flex-none rounded-pill inset-ring inset-ring-line-strong"
          />
        )}
        <span className={cx("truncate text-label text-ink-heading", item.code && "font-semibold")}>
          {item.code ? <bdi dir="ltr">{item.code}</bdi> : name}
        </span>
      </span>
      {kind !== "sizes" && (
        <span lang={lang === "ar" ? "en" : "ar"} className="truncate text-body text-ink">
          {other}
        </span>
      )}
      {kind === "colors" ? (
        <code dir="ltr" className="w-fit rounded-xs bg-surface-sunken px-2 py-0.5 text-body-sm">
          {item.hex}
        </code>
      ) : kind === "age-groups" ? (
        <span className="text-body-sm text-ink-muted">
          {item.minAge === null && item.maxAge === null
            ? t("anyAge")
            : t("ages", {
                min: item.minAge === null ? "" : num(item.minAge),
                max: item.maxAge === null ? "" : num(item.maxAge),
              })}
        </span>
      ) : kind !== "sizes" ? (
        <span dir="ltr" className="truncate text-start text-body-sm text-ink-muted">
          {item.slug}
        </span>
      ) : null}
      <span
        className={cx(
          "text-body-sm tabular-nums",
          item.productCount > 0 ? "text-ink" : "text-ink-muted",
        )}
      >
        {t("usedIn", { count: item.productCount, shown: num(item.productCount) })}
      </span>
      <Switch
        label={
          <>
            <span className="sr-only">{t("activeLabel", { name })}</span>
            <span aria-hidden className="text-body-sm text-ink-muted">
              {t(item.isActive ? "active" : "inactive")}
            </span>
          </>
        }
        checked={item.isActive}
        disabled={readOnly || pending}
        onChange={(event) => onActive(event.target.checked)}
      />
      <span className="flex items-center gap-1 ms-auto">
        <IconButton
          icon={readOnly ? Eye : Pencil}
          label={t(readOnly ? "view" : "edit", { name })}
          onClick={onEdit}
        />
        {!readOnly && (
          <IconButton
            icon="trash"
            label={t("deleteLabel", { name })}
            onClick={onDelete}
            className="text-danger"
          />
        )}
      </span>
    </div>
  );
}
