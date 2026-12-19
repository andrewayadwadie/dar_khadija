"use client";

import { useApi } from "@dar-khadija/api-client";
import { Badge, type BadgeProps, Icon, IconButton, Menu, Price, useLocale } from "@dar-khadija/ui";
import { useQueryClient } from "@tanstack/react-query";
import { Copy, EllipsisVertical, Pencil, Trophy } from "lucide-react";
import { useTranslations } from "next-intl";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import type { Column } from "@/components/DataTable";
import { useToast } from "@/components/ToastProvider";
import { useErrorText } from "@/lib/use-error-text";
import { useReadOnly } from "@/lib/write-access";
import type { BulkAction } from "./BulkBar";
import { type Product, useProductName } from "./products";

const statusTones: Record<Product["status"], BadgeProps["tone"]> = {
  Active: "success",
  Draft: "neutral",
  Archived: "warning",
};

export function useColumns({
  onBulk,
}: {
  /** A change to one product goes the same way as a bulk change, with the same result. */
  onBulk: (product: Product, action: BulkAction) => void;
}): Column<Product>[] {
  const t = useTranslations("dashboard.catalog.products");
  const { num } = useLocale();
  const nameOf = useProductName();
  const path = usePathname();

  return [
    {
      id: "product",
      header: t("columns.name"),
      cell: (product) => (
        <div className="flex min-w-64 items-center gap-3">
          <Cover product={product} />
          <div className="grid gap-0.5">
            <Link
              href={`${path}/${product.id}/edit`}
              className="font-semibold text-ink-heading hover:underline"
            >
              {nameOf(product)}
            </Link>
            <span className="text-caption text-ink-muted">
              {t("variants", { count: product.variantCount, shown: num(product.variantCount) })}
            </span>
          </div>
        </div>
      ),
    },
    {
      id: "category",
      header: t("columns.category"),
      cell: ({ categoryNameAr, categoryNameEn }) => (
        <LangText ar={categoryNameAr} en={categoryNameEn} />
      ),
    },
    {
      id: "price",
      header: t("columns.price"),
      cell: ({ price, compareAtPrice }) => (
        <Price
          amount={price}
          compareAt={compareAtPrice ?? undefined}
          size="sm"
          showDiscount={false}
          className="whitespace-nowrap"
        />
      ),
    },
    {
      id: "stock",
      header: t("columns.stock"),
      cell: ({ stock, isLowStock }) =>
        stock === 0 ? (
          <Badge tone="danger">{t("out")}</Badge>
        ) : isLowStock ? (
          <Badge tone="warning">{t("left", { count: num(stock) })}</Badge>
        ) : (
          <span className="whitespace-nowrap text-ink-muted">
            {t("pieces", { count: stock, shown: num(stock) })}
          </span>
        ),
    },
    {
      id: "status",
      header: t("columns.status"),
      cell: ({ status }) => <Badge tone={statusTones[status]}>{t(`statuses.${status}`)}</Badge>,
    },
    {
      id: "bestSeller",
      header: t("bestSeller"),
      cell: ({ isBestSeller }) =>
        isBestSeller ? (
          <Icon name={Trophy} size={18} label={t("bestSellerMark")} className="text-accent-text" />
        ) : (
          <span className="text-ink-muted">—</span>
        ),
    },
    {
      id: "actions",
      header: <span className="sr-only">{t("columns.actions")}</span>,
      cell: (product) => <Actions product={product} onBulk={onBulk} />,
    },
  ];
}

function LangText({ ar, en }: { ar: string; en: string }) {
  const { lang } = useLocale();
  return lang === "ar" ? ar : en;
}

/** In CSS pixels. */
const COVER = 56;

/** A fixed box, so a picture that arrives late does not move the row. */
function Cover({ product: { cover } }: { product: Product }) {
  const box =
    "grid size-14 flex-none place-items-center overflow-hidden rounded-sm bg-surface-sunken";
  if (!cover) {
    return (
      <span className={box}>
        <Icon name="hanger" size={20} className="text-ink-muted" />
      </span>
    );
  }
  // Sharp on a screen with two pixels to a point.
  const width = Math.min(...cover.widths.filter((w) => w >= 2 * COVER), Math.max(...cover.widths));
  return (
    <span
      className={box}
      style={{ backgroundImage: `url(${cover.lqip})`, backgroundSize: "cover" }}
    >
      {/* eslint-disable-next-line @next/next/no-img-element -- the API already made the sizes */}
      <img
        src={cover.url.replace(/-\d+\.webp$/, `-${width}.webp`)}
        alt=""
        width={COVER}
        height={COVER}
        loading="lazy"
        className="size-full object-cover"
      />
    </span>
  );
}

function Actions({
  product,
  onBulk,
}: {
  product: Product;
  onBulk: (product: Product, action: BulkAction) => void;
}) {
  const t = useTranslations("dashboard.catalog.products");
  const readOnly = useReadOnly();
  const nameOf = useProductName();
  const path = usePathname();
  const name = nameOf(product);
  const duplicate = useDuplicate();

  return (
    <div className="flex justify-end gap-1.5">
      {!readOnly && (
        <>
          <IconButton
            icon={Pencil}
            size="sm"
            variant="outline"
            label={`${t("edit")} ${name}`}
            href={`${path}/${product.id}/edit`}
          />
          <IconButton
            icon={Copy}
            size="sm"
            variant="outline"
            label={`${t("duplicate")} ${name}`}
            disabled={duplicate.pending}
            onClick={() => duplicate.run(product.id, name)}
          />
        </>
      )}
      <Menu
        label={t("more", { name })}
        trigger={<Icon name={EllipsisVertical} size={18} />}
        className="grid size-9 place-items-center rounded-full border-[1.5px] border-line-strong text-ink hover:bg-surface-sunken"
        items={[
          { label: t("stockPage"), href: `${path}/${product.id}/stock` },
          ...(readOnly
            ? []
            : product.status === "Active"
              ? [
                  {
                    label: t("bulk.deactivate"),
                    onSelect: () => onBulk(product, { action: "Deactivate" }),
                  },
                ]
              : [
                  {
                    label: t("bulk.activate"),
                    onSelect: () => onBulk(product, { action: "Activate" }),
                  },
                ]),
        ]}
      />
    </div>
  );
}

/** The copy is a draft; she goes straight to it, to give it its own name and stock. */
/** Copies a product as a draft and opens the copy. */
export function useDuplicate() {
  const t = useTranslations("dashboard.catalog.products");
  const toast = useToast();
  const errorText = useErrorText();
  const router = useRouter();
  const { lang } = useLocale();
  const queryClient = useQueryClient();
  const copy = useApi().useMutation("post", "/api/v1/admin/products/{id}/duplicate");

  return {
    pending: copy.isPending,
    run(id: number, name: string) {
      copy.mutate(
        { params: { path: { id } } },
        {
          onSuccess: (made) => {
            toast("success", t("duplicated", { name }));
            void queryClient.invalidateQueries({ queryKey: ["get", "/api/v1/admin/products"] });
            router.push(`/${lang}/catalog/products/${made.id}/edit`);
          },
          onError: (error) => toast("danger", errorText(error)),
        },
      );
    },
  };
}
