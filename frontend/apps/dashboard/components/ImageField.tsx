"use client";

import { useApi } from "@dar-khadija/api-client";
import { Button, cx, Icon } from "@dar-khadija/ui";
import { Image as Picture } from "lucide-react";
import { useTranslations } from "next-intl";
import { type DragEvent, useId, useRef, useState } from "react";
import { useErrorText } from "@/lib/use-error-text";

export interface ImageFieldProps {
  label: string;
  hint?: string;
  /** Inside the empty frame, such as the size that fits best. */
  placeholder?: string;
  /** The address of the stored picture. */
  value: string | null;
  /** The size comes with a new picture. */
  onChange: (url: string | null, size?: { width: number; height: number }) => void;
  /** From the form, such as "choose a picture". A failed upload shows its own. */
  error?: string;
  className?: string;
  /** Shows the picture only: nothing to upload, drop or remove. */
  readOnly?: boolean;
}

/** Uploads at once and hands over the address. The form that it is in still has to be saved. */
export function ImageField({
  label,
  hint,
  placeholder,
  value,
  onChange,
  error,
  className,
  readOnly = false,
}: ImageFieldProps) {
  const t = useTranslations("dashboard.image");
  const errorText = useErrorText();
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const [chosen, setChosen] = useState<string | null>(null);
  const upload = useApi().useMutation("post", "/api/v1/admin/uploads/images");
  const message = upload.error ? errorText(upload.error) : error;
  const picture = chosen ?? value;

  function drop(event: DragEvent) {
    event.preventDefault(); // Or the browser leaves the page to open the file.
    send(event.dataTransfer.files[0]);
  }

  function send(file: File | undefined) {
    if (!file || upload.isPending) return;

    const body = new FormData();
    body.append("file", file);
    const preview = URL.createObjectURL(file);
    setChosen(preview);
    upload.mutate(
      // The generated type calls a file "IFormFile"; FormData is what is really sent.
      { body: body as never },
      {
        onSuccess: ({ url, width, height }) => onChange(url, { width, height }),
        onSettled: () => {
          setChosen(null);
          URL.revokeObjectURL(preview);
        },
      },
    );
  }

  function remove() {
    upload.reset();
    onChange(null);
    input.current?.focus();
  }

  const frame = cx(
    "relative grid aspect-[1200/630] place-items-center overflow-hidden rounded-md border-[1.5px] bg-surface-sunken",
    message ? "border-danger" : "border-line-strong",
    !picture && "border-dashed",
  );
  const shown = picture ? (
    // eslint-disable-next-line @next/next/no-img-element -- also shows a file that is not uploaded yet
    <img
      src={picture}
      alt=""
      className={cx("size-full object-contain", upload.isPending && "opacity-50")}
    />
  ) : (
    <span className="flex items-center gap-2 p-4 text-body-sm text-ink-muted">
      <Icon name={Picture} size={20} />
      {readOnly ? t("none") : (placeholder ?? t("empty"))}
    </span>
  );

  return (
    <div role="group" aria-labelledby={`${id}-label`} className={cx("grid gap-1.5", className)}>
      <span id={`${id}-label`} className="text-label text-ink">
        {label}
      </span>
      {readOnly ? (
        <div className={frame}>{shown}</div>
      ) : (
        <label
          htmlFor={id}
          onDragOver={(event) => event.preventDefault()}
          onDrop={drop}
          className={cx(frame, "cursor-pointer")}
        >
          {shown}
          {upload.isPending && (
            <span
              role="progressbar"
              aria-label={t("uploading")}
              className="absolute inset-x-0 bottom-0 h-1.5 overflow-hidden bg-surface-raised"
            >
              <span className="block h-full bg-secondary motion-safe:animate-[shimmer_1.2s_linear_infinite] motion-safe:rtl:[animation-direction:reverse]" />
            </span>
          )}
        </label>
      )}
      {!readOnly && (
        <p
          id={`${id}-message`}
          role={message ? "alert" : undefined}
          className={cx("text-body-sm", message ? "text-danger" : "text-ink-muted")}
        >
          {message ?? hint ?? t("hint")}
        </p>
      )}
      {!readOnly && (
        <div className="flex flex-wrap gap-2">
          <input
            ref={input}
            id={id}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            aria-label={`${t(value ? "replace" : "choose")}: ${label}`}
            aria-describedby={`${id}-message`}
            disabled={upload.isPending}
            onChange={(event) => {
              send(event.target.files?.[0]);
              event.target.value = ""; // So that the same file can be chosen again after a failure.
            }}
            className="peer sr-only"
          />
          {/* The input itself is the control; this is its look. */}
          <label
            htmlFor={id}
            className="inline-flex h-9 cursor-pointer items-center rounded-pill border-[1.5px] border-line-strong px-4 text-body-sm font-semibold text-ink peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-focus peer-disabled:cursor-not-allowed peer-disabled:opacity-45 hover:bg-surface-sunken"
          >
            {t(upload.isPending ? "uploading" : value ? "replace" : "choose")}
          </label>
          {value && !upload.isPending && (
            <Button variant="ghost" size="sm" iconStart="trash" onClick={remove}>
              {t("remove")}
            </Button>
          )}
        </div>
      )}
    </div>
  );
}
