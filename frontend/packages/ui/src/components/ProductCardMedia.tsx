"use client";

import useEmblaCarousel from "embla-carousel-react";
import Image, { type StaticImageData } from "next/image";
import Link from "next/link";
import {
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import pattern from "../../brand/pattern-background.png";
import { cx } from "../cx";
import { type Locale, useLocale } from "../locale/LocaleProvider";
import { Icon } from "./Icon";

export interface ProductCardImage {
  url: string | StaticImageData;
  width?: number;
  height?: number;
  alt: string;
  blurDataURL?: string;
}

interface ProductCardMediaProps {
  images: ProductCardImage[];
  href?: string;
  locale?: Locale;
  sizes?: string;
  eager?: boolean;
  soldOut?: boolean;
  unoptimized?: boolean;
  children?: ReactNode;
}

const touchQuery = "(hover: none) and (pointer: coarse)";
const mediaFallback = () => false;
const isTouch = () => window.matchMedia?.(touchQuery).matches ?? false;

function subscribeToTouch(onChange: () => void) {
  const query = window.matchMedia?.(touchQuery);
  query?.addEventListener?.("change", onChange);
  return () => query?.removeEventListener?.("change", onChange);
}

export function ProductCardMedia({
  images,
  href,
  locale,
  sizes = "(min-width: 1024px) 25vw, (min-width: 768px) 33vw, 50vw",
  eager,
  soldOut,
  unoptimized,
  children,
}: ProductCardMediaProps) {
  const { dir, num, t } = useLocale(locale);
  const touch = useSyncExternalStore(subscribeToTouch, isTouch, mediaFallback);
  const multiple = images.length > 1;
  const swipe = touch && multiple;
  const [viewportRef, carousel] = useEmblaCarousel({
    direction: dir,
    dragFree: false,
    breakpoints: { "(prefers-reduced-motion: reduce)": { duration: 0 } },
  });
  const [loadMore, setLoadMore] = useState(false);
  const [selected, setSelected] = useState(0);
  const [preview, setPreview] = useState<number | null>(null);
  const active = Math.min(touch ? selected : (preview ?? selected), images.length - 1);
  const entryX = useRef<number | null>(null);

  useEffect(() => {
    if (!carousel) return;
    const onSelect = () => setSelected(carousel.selectedScrollSnap());
    carousel.on("select", onSelect);
    return () => {
      carousel.off("select", onSelect);
    };
  }, [carousel]);

  useEffect(() => {
    if (swipe) carousel?.scrollTo(active);
  }, [active, carousel, swipe]);

  const label = (index: number) =>
    `${t("image")} ${num(index + 1)} ${t("imageOf")} ${num(images.length)}`;

  function select(index: number) {
    setLoadMore(true);
    setPreview(null);
    setSelected(index);
  }

  function enter(event: PointerEvent<HTMLDivElement>) {
    if (!multiple || touch || event.pointerType === "touch") return;
    entryX.current = event.clientX;
    setLoadMore(true);
    setPreview(1);
  }

  function move(event: PointerEvent<HTMLDivElement>) {
    if (!multiple || touch || event.pointerType === "touch" || entryX.current === event.clientX)
      return;
    const { left: start, right: end, width } = event.currentTarget.getBoundingClientRect();
    if (!width) return;
    entryX.current = null;
    const offset = dir === "rtl" ? end - event.clientX : event.clientX - start;
    setPreview(
      Math.max(0, Math.min(images.length - 1, Math.floor((offset / width) * images.length))),
    );
  }

  function moveDot(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
    event.preventDefault();
    const step = event.key === (dir === "rtl" ? "ArrowLeft" : "ArrowRight") ? 1 : -1;
    const next = (index + step + images.length) % images.length;
    select(next);
    const button = event.currentTarget.parentElement?.children.item(next);
    if (button instanceof HTMLButtonElement) button.focus();
  }

  return (
    <div
      dir={dir}
      className="relative aspect-product overflow-hidden rounded-md bg-surface-brand shadow-sm group-hover/card:shadow-md"
      onPointerEnter={enter}
      onPointerLeave={() => setPreview(null)}
    >
      <div
        ref={swipe ? viewportRef : undefined}
        data-card-viewport
        className={cx("absolute inset-0 overflow-hidden", swipe && "touch-pan-y")}
        onPointerMove={move}
      >
        <div className={cx("h-full", swipe ? "flex" : "grid grid-cols-1 grid-rows-1")}>
          {images.length === 0 && <Picture sizes={sizes} />}
          {images.map((image, index) => (
            <div
              key={index}
              aria-hidden={index !== active || undefined}
              className={cx(
                "relative min-w-0",
                swipe
                  ? "basis-full shrink-0 grow-0"
                  : "col-start-1 row-start-1 motion-safe:transition-opacity motion-safe:duration-base",
                !swipe && (index === active ? "opacity-100" : "opacity-0"),
              )}
            >
              {(index === 0 || loadMore || swipe) && (
                <Picture
                  image={image}
                  sizes={sizes}
                  eager={index === 0 && eager}
                  soldOut={soldOut}
                  unoptimized={unoptimized}
                />
              )}
            </div>
          ))}
        </div>
        {href && (
          <Link
            href={href}
            prefetch={false}
            tabIndex={-1}
            aria-hidden
            className="absolute inset-0"
          />
        )}
      </div>
      {multiple && (
        <>
          <div className="absolute inset-x-0 bottom-1 flex justify-center">
            <div className="flex rounded-pill bg-surface-raised/90">
              {images.map((_, index) => (
                <button
                  key={index}
                  type="button"
                  tabIndex={index === active ? 0 : -1}
                  aria-label={label(index)}
                  aria-current={index === active ? true : undefined}
                  className="grid size-6 place-items-center rounded-pill md:size-7"
                  onClick={() => select(index)}
                  onKeyDown={(event) => moveDot(event, index)}
                  onPointerEnter={(event) => {
                    if (!touch && event.pointerType !== "touch") setPreview(index);
                  }}
                >
                  <span
                    className={cx(
                      "rounded-pill",
                      index === active ? "size-2 bg-ink" : "size-1.5 bg-ink-muted",
                    )}
                  />
                </button>
              ))}
            </div>
          </div>
          <span aria-live="polite" aria-atomic="true" className="sr-only">
            {label(active)}
          </span>
        </>
      )}
      {children}
    </div>
  );
}

function Picture({
  image,
  sizes,
  eager,
  soldOut,
  unoptimized,
}: {
  image?: ProductCardImage;
  sizes: string;
  eager?: boolean;
  soldOut?: boolean;
  unoptimized?: boolean;
}) {
  const [failedUrl, setFailedUrl] = useState<ProductCardImage["url"]>();
  if (!image?.url || failedUrl === image.url) {
    return (
      <div className="relative grid size-full place-items-center text-ink-muted" aria-hidden>
        <Image src={pattern} alt="" fill sizes={sizes} className="object-cover opacity-25" />
        <Icon name="hanger" size={40} className="relative" />
      </div>
    );
  }

  const dimensions =
    image.width && image.height
      ? { width: image.width, height: image.height }
      : ({ fill: true } as const);

  return (
    <Image
      src={image.url}
      alt={image.alt}
      {...dimensions}
      sizes={sizes}
      loading={eager ? "eager" : "lazy"}
      placeholder={image.blurDataURL ? "blur" : "empty"}
      blurDataURL={image.blurDataURL}
      unoptimized={unoptimized}
      onError={() => setFailedUrl(image.url)}
      className={cx(
        "absolute inset-0 size-full object-cover motion-safe:transition-transform motion-safe:duration-base motion-safe:group-hover/card:scale-103",
        soldOut && "opacity-55",
      )}
    />
  );
}
