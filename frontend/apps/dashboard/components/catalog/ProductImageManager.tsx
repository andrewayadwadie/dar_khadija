"use client";

import { type components, useApi } from "@dar-khadija/api-client";
import {
  Alert,
  Badge,
  Button,
  cx,
  Icon,
  Modal,
  Select,
  TextField,
  useLocale,
} from "@dar-khadija/ui";
import { Upload } from "lucide-react";
import { useTranslations } from "next-intl";
import { type DragEvent, useId, useRef, useState } from "react";
import { useToast } from "@/components/ToastProvider";
import { useDialogState } from "@/lib/use-dialog-state";
import { useErrorText } from "@/lib/use-error-text";
import { SortableList } from "../SortableList";
import type { Lookup } from "./VariantMatrix";

export type ProductImage = components["schemas"]["ProductImageView"];
type ProductView = components["schemas"]["ProductView"];

const TYPES = ["image/jpeg", "image/png", "image/webp"];
const MAX_BYTES = 10 * 1024 * 1024;
/** The tiles are about 160 px wide: twice that for sharp screens. */
const TILE = 320;
const MAX_ALT = 200;

/** The smallest stored width that is sharp enough; each width sits beside the widest as `-{width}.webp`. */
export function sourceOf(image: Pick<ProductImage, "url" | "widths">, wanted: number) {
  const enough = image.widths.filter((width) => width >= wanted);
  const width = enough.length > 0 ? Math.min(...enough) : Math.max(...image.widths);
  return image.url.replace(/-\d+\.webp$/, `-${width}.webp`);
}

export interface ProductImageManagerProps {
  /** Before the first save there is no product to put pictures on. */
  productId: number | null;
  images: ProductImage[];
  /** The order, colours and alt texts, saved with the form. */
  onChange: (images: ProductImage[]) => void;
  /** An upload or a deletion, which the server has already saved. */
  onServerChange: (product: ProductView) => void;
  /** The colours the product comes in. */
  colors: readonly Lookup[];
  readOnly?: boolean;
}

interface Refusal {
  name: string;
  reason: string;
}

/** Uploads at once; the order, colour and alt text of each picture wait for the form's save. */
export function ProductImageManager({
  productId,
  images,
  onChange,
  onServerChange,
  colors,
  readOnly = false,
}: ProductImageManagerProps) {
  const t = useTranslations("dashboard.catalog.images");
  const tCommon = useTranslations("dashboard.common");
  const { num, lang } = useLocale();
  const errorText = useErrorText();
  const toast = useToast();
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const api = useApi();
  const upload = api.useMutation("post", "/api/v1/admin/products/{id}/images");
  const remove = api.useMutation("delete", "/api/v1/admin/products/{id}/images/{imageId}");
  const [waiting, setWaiting] = useState<{ key: number; name: string }[]>([]);
  const [refused, setRefused] = useState<Refusal[]>([]);
  const [openId, setOpenId] = useState<number | null>(null);
  const deleting = useDialogState<ProductImage>();
  const next = useRef(0);

  const numberOf = (image: ProductImage) => images.findIndex((each) => each.id === image.id) + 1;
  const nameOf = (image: ProductImage) => t("picture", { n: num(numberOf(image)) });
  const colorName = (colorId: number | null) => {
    const color = colors.find((each) => each.id === colorId);
    if (!color) return null;
    return (lang === "en" ? color.nameEn : color.nameAr) ?? color.nameAr ?? "";
  };
  const opened = images.find((image) => image.id === openId);

  async function add(files: File[]) {
    if (productId === null || files.length === 0) return;
    const wrong: Refusal[] = [];
    const fine: { key: number; file: File }[] = [];
    for (const file of files) {
      if (!TYPES.includes(file.type)) wrong.push({ name: file.name, reason: t("badType") });
      else if (file.size > MAX_BYTES) wrong.push({ name: file.name, reason: t("tooBig") });
      else fine.push({ key: next.current++, file });
    }
    setRefused(wrong);
    setWaiting((now) => [...now, ...fine.map(({ key, file }) => ({ key, name: file.name }))]);

    // One at a time: each answer is the product with its newest row version.
    for (const { key, file } of fine) {
      const body = new FormData();
      body.append("files", file);
      try {
        const product = await upload.mutateAsync({
          params: { path: { id: productId } },
          // The generated type calls the files "IFormFileCollection"; FormData is what is really sent.
          body: body as never,
        });
        onServerChange(product);
      } catch (failure) {
        setRefused((now) => [...now, { name: file.name, reason: errorText(failure) }]);
      } finally {
        setWaiting((now) => now.filter((each) => each.key !== key));
      }
    }
  }

  function drop(event: DragEvent) {
    event.preventDefault(); // Or the browser leaves the page to open the file.
    void add([...event.dataTransfer.files]);
  }

  function describe(image: ProductImage, patch: Partial<ProductImage>) {
    onChange(images.map((each) => (each.id === image.id ? { ...each, ...patch } : each)));
  }

  function confirmDelete() {
    const image = deleting.subject;
    if (!image || productId === null) return;
    remove.mutate(
      { params: { path: { id: productId, imageId: image.id } } },
      {
        onSuccess(product) {
          deleting.close();
          if (openId === image.id) setOpenId(null);
          onServerChange(product);
          toast("success", t("removed"));
        },
        onError: (failure) => toast("danger", errorText(failure)),
      },
    );
  }

  return (
    <div className="grid gap-5">
      <div className="flex justify-end">
        <Badge>{t("count", { count: images.length, n: num(images.length) })}</Badge>
      </div>

      {productId === null ? (
        <p className="rounded-md border-[1.5px] border-dashed border-line-strong bg-surface-sunken p-5 text-body-sm text-ink-muted">
          {t("saveFirst")}
        </p>
      ) : (
        !readOnly && (
          <label
            htmlFor={id}
            onDragOver={(event) => event.preventDefault()}
            onDrop={drop}
            className="flex cursor-pointer flex-wrap items-center gap-4 rounded-md border-[1.5px] border-dashed border-line-strong bg-surface-sunken p-5 has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-focus"
          >
            <span className="grid size-12 flex-none place-items-center rounded-full bg-surface-raised text-accent-text">
              <Icon name={Upload} size={22} />
            </span>
            <span className="grid min-w-0 flex-1 gap-1">
              <span className="text-title font-semibold text-ink">{t("drop")}</span>
              <span className="text-body-sm text-ink-muted">{t("formats")}</span>
            </span>
            <input
              ref={input}
              id={id}
              type="file"
              multiple
              accept={TYPES.join(",")}
              aria-label={t("choose")}
              onChange={(event) => {
                void add([...(event.target.files ?? [])]);
                event.target.value = ""; // So that the same files can be chosen again.
              }}
              className="peer sr-only"
            />
            <span
              aria-hidden
              className="inline-flex h-11 items-center rounded-pill border-[1.5px] border-line-strong bg-surface-raised px-5 text-label font-semibold text-ink hover:bg-surface-sunken"
            >
              {t("choose")}
            </span>
          </label>
        )
      )}

      {refused.length > 0 && (
        <Alert
          tone="danger"
          title={t("refused", { count: refused.length, n: num(refused.length) })}
          onClose={() => setRefused([])}
        >
          <ul className="grid gap-1">
            {refused.map(({ name, reason }, at) => (
              <li key={at}>
                <span dir="ltr">{name}</span>: {reason}
              </li>
            ))}
          </ul>
        </Alert>
      )}

      {images.length === 0 && waiting.length === 0 ? (
        productId !== null && <p className="text-body-sm text-ink-muted">{t("empty")}</p>
      ) : (
        <SortableList
          items={images}
          label={t("list")}
          look="grid"
          nameOf={nameOf}
          disabled={readOnly}
          onReorder={onChange}
        >
          {(image) => {
            const at = numberOf(image);
            const name = nameOf(image);
            const mark = at <= 2 ? t(at === 1 ? "cover" : "hover") : undefined;
            return (
              <div className="grid gap-1.5">
                <button
                  type="button"
                  // The visible mark is part of the name (WCAG 2.5.3).
                  aria-label={mark ? t("editMarked", { name, mark }) : t("edit", { name })}
                  aria-pressed={openId === image.id}
                  onClick={() => setOpenId(openId === image.id ? null : image.id)}
                  style={{ backgroundImage: `url(${image.lqip})` }}
                  className={cx(
                    "relative block aspect-4/5 w-full overflow-hidden rounded-md border-2 bg-surface-sunken bg-cover bg-center",
                    openId === image.id ? "border-secondary" : "border-transparent",
                  )}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element -- sized by the stored widths */}
                  <img
                    src={sourceOf(image, TILE)}
                    alt=""
                    loading="lazy"
                    className="size-full object-cover"
                  />
                  {mark && (
                    <span className="absolute end-2 top-2 rounded-pill bg-surface-raised px-2.5 py-0.5 text-caption font-semibold text-ink shadow-xs">
                      {mark}
                    </span>
                  )}
                </button>
                {!readOnly && (
                  <button
                    type="button"
                    aria-label={t("remove", { name })}
                    title={t("remove", { name })}
                    onClick={() => deleting.show(image)}
                    className="absolute start-13 bottom-9 grid size-9 place-items-center rounded-pill bg-surface-raised text-danger shadow-xs hover:bg-danger-soft"
                  >
                    <Icon name="trash" size={16} />
                  </button>
                )}
                <span className="flex items-center gap-1.5 text-body-sm text-ink-muted">
                  <span
                    aria-hidden
                    className="size-3 rounded-full border border-line"
                    style={{
                      backgroundColor:
                        colors.find((each) => each.id === image.colorId)?.hex ?? undefined,
                    }}
                  />
                  {colorName(image.colorId) ?? t("allColors")}
                </span>
              </div>
            );
          }}
        </SortableList>
      )}

      {waiting.length > 0 && (
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6">
          {waiting.map(({ key, name }) => (
            <li
              key={key}
              className="relative grid aspect-4/5 place-items-center overflow-hidden rounded-md bg-surface-sunken p-3 text-center text-body-sm text-ink-muted"
            >
              <span dir="ltr" className="wrap-anywhere">
                {name}
              </span>
              <span
                role="progressbar"
                aria-label={t("uploading", { name })}
                className="absolute inset-x-0 bottom-0 h-1.5 overflow-hidden bg-surface-raised"
              >
                <span className="block h-full bg-secondary motion-safe:animate-[shimmer_1.2s_linear_infinite] motion-safe:rtl:[animation-direction:reverse]" />
              </span>
            </li>
          ))}
        </ul>
      )}

      {opened && (
        <div className="grid gap-4 rounded-md bg-surface-sunken p-4 md:grid-cols-3">
          <Select
            label={t("colorOf", { name: nameOf(opened) })}
            hint={t("colorHint")}
            disabled={readOnly}
            value={opened.colorId === null ? "" : String(opened.colorId)}
            onChange={(event) =>
              describe(opened, {
                colorId: event.target.value === "" ? null : Number(event.target.value),
              })
            }
            options={[
              { value: "", label: t("allColors") },
              ...colors.map((color) => ({
                value: String(color.id),
                label: colorName(color.id) ?? "",
              })),
            ]}
          />
          <TextField
            label={t("altAr")}
            lang="ar"
            dir="rtl"
            maxLength={MAX_ALT}
            readOnly={readOnly}
            value={opened.altAr ?? ""}
            onChange={(event) => describe(opened, { altAr: event.target.value })}
          />
          <TextField
            label={t("altEn")}
            lang="en"
            dir="ltr"
            maxLength={MAX_ALT}
            readOnly={readOnly}
            value={opened.altEn ?? ""}
            onChange={(event) => describe(opened, { altEn: event.target.value })}
          />
        </div>
      )}

      <Modal
        open={deleting.open}
        onClose={deleting.close}
        title={t("removeTitle")}
        footer={
          <>
            <Button variant="primary" loading={remove.isPending} onClick={confirmDelete}>
              {t("removeConfirm")}
            </Button>
            <Button variant="ghost" onClick={deleting.close}>
              {tCommon("cancel")}
            </Button>
          </>
        }
      >
        <p className="text-body text-ink">{t("removeLead")}</p>
      </Modal>
    </div>
  );
}
