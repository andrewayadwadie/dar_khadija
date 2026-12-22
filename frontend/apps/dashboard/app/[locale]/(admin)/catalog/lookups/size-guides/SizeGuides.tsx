"use client";

import { useApi } from "@dar-khadija/api-client";
import { Button, cx, Icon, Skeleton, useLocale } from "@dar-khadija/ui";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { LoadError } from "@/components/PageGuard";
import { PageHeader } from "@/components/PageHeader";
import { useReadOnly } from "@/lib/write-access";
import type { CategoryNode } from "../../categories/category-form";
import { GUIDES, KindTabs, LIST } from "../KindTabs";
import { lookupName } from "../lookup-form";
import { SizeGuideEditor, type Target } from "./SizeGuideEditor";
import { type SizeGuideView, targetOf } from "./size-guide-form";

/** The guide open in the editor: one from the list, or a new one (counted, so each starts empty). */
type Open = { kind: "guide"; id: number } | { kind: "new"; visit: number };

export function SizeGuides() {
  const t = useTranslations("dashboard.catalog.sizeGuides");
  const tKinds = useTranslations("dashboard.catalog.lookups");
  const { lang } = useLocale();
  const readOnly = useReadOnly();
  const api = useApi();
  const guides = api.useQuery("get", GUIDES);
  const tree = api.useQuery("get", "/api/v1/admin/categories");
  const types = api.useQuery("get", LIST, { params: { path: { kind: "product-types" } } });
  const [chosen, setChosen] = useState<Open>();

  const targets: Target[] = [
    ...(tree.data ?? [])
      .flatMap((parent: CategoryNode) => [
        { value: `category:${parent.id}`, label: lang === "ar" ? parent.nameAr : parent.nameEn },
        ...parent.children.map((child) => ({
          value: `category:${child.id}`,
          label: `${lang === "ar" ? parent.nameAr : parent.nameEn} › ${lang === "ar" ? child.nameAr : child.nameEn}`,
        })),
      ])
      .map((target) => ({ ...target, group: "category" as const })),
    ...(types.data ?? []).map((type) => ({
      value: `type:${type.id}`,
      label: lookupName(lang, type),
      group: "type" as const,
    })),
  ];
  const labelOf = (guide: SizeGuideView) => {
    const target = targets.find((each) => each.value === targetOf(guide));
    return (
      target && t(target.group === "category" ? "forCategory" : "forType", { name: target.label })
    );
  };

  const header = (
    <>
      <PageHeader
        title={tKinds("title")}
        lead={readOnly ? t("leadReadOnly") : t("lead")}
        action={
          !readOnly && (
            <Button
              iconStart="plus"
              onClick={() =>
                setChosen((now) => ({
                  kind: "new",
                  visit: now?.kind === "new" ? now.visit + 1 : 1,
                }))
              }
            >
              {tKinds("kinds.size-guides.new")}
            </Button>
          )
        }
      />
      <KindTabs current="size-guides" />
    </>
  );

  const failed = guides.isError || tree.isError || types.isError;
  if (failed) {
    return (
      <>
        {header}
        <LoadError
          onRetry={() => {
            for (const query of [guides, tree, types]) if (query.isError) void query.refetch();
          }}
        />
      </>
    );
  }

  const list = guides.data;
  const ready = list && tree.data && types.data;
  // The first guide opens by itself; with none, a new one when she may add it.
  const open: Open | undefined =
    chosen ??
    (list?.[0]
      ? { kind: "guide", id: list[0].id }
      : readOnly
        ? undefined
        : { kind: "new", visit: 0 });
  const openGuide =
    open?.kind === "guide" ? list?.find((guide) => guide.id === open.id) : undefined;
  const taken = (list ?? []).filter((guide) => guide.id !== openGuide?.id).map(targetOf);

  return (
    <>
      {header}
      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,18rem)_minmax(0,1fr)]">
        <nav aria-labelledby="guides-title" className="grid gap-3">
          <h2 id="guides-title" className="text-label text-ink-muted">
            {t("listTitle")}
          </h2>
          {!ready ? (
            <div role="status" className="grid gap-2" aria-busy aria-label={t("loading")}>
              {[1, 2, 3].map((key) => (
                <Skeleton key={key} className="h-18 rounded-md" />
              ))}
            </div>
          ) : list.length === 0 ? (
            <p className="rounded-md border border-dashed border-line-strong p-5 text-body-sm text-ink-muted">
              {t("empty")}
            </p>
          ) : (
            <ul className="grid gap-2">
              {list.map((guide) => {
                const current = openGuide?.id === guide.id;
                return (
                  <li key={guide.id}>
                    <button
                      type="button"
                      aria-current={current ? "page" : undefined}
                      onClick={() => setChosen({ kind: "guide", id: guide.id })}
                      className={cx(
                        "grid w-full gap-0.5 rounded-md border px-4 py-3 text-start transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus",
                        current
                          ? "border-primary bg-surface-brand"
                          : "border-line bg-surface-raised hover:bg-surface-sunken",
                      )}
                    >
                      <span className="text-label text-ink-heading">
                        {lang === "ar" ? guide.titleAr : guide.titleEn}
                      </span>
                      <span className="text-body-sm text-ink-muted">{labelOf(guide)}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </nav>
        {!ready ? (
          <Skeleton className="h-96 rounded-lg" />
        ) : open ? (
          <SizeGuideEditor
            key={open.kind === "guide" ? `guide-${open.id}` : `new-${open.visit}`}
            guide={openGuide}
            targets={targets}
            taken={taken}
            onSaved={(id) => setChosen({ kind: "guide", id })}
            onDeleted={() => setChosen(undefined)}
          />
        ) : (
          <div className="grid justify-items-center gap-4 rounded-md border border-dashed border-line-strong p-10 text-center">
            <Icon name="hanger" size={32} className="text-ink-muted" />
            <p className="text-body text-ink">{t("empty")}</p>
          </div>
        )}
      </div>
    </>
  );
}
