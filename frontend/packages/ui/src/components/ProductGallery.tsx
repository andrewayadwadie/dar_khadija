"use client";

import { useReducedMotionSafe } from "@dar-khadija/motion";
import useEmblaCarousel from "embla-carousel-react";
import Image, { type StaticImageData } from "next/image";
import {
  type KeyboardEvent,
  lazy,
  type PointerEvent,
  type RefObject,
  Suspense,
  useEffect,
  useRef,
  useState,
} from "react";
import { cx } from "../cx";
import { type Locale, useLocale } from "../locale/LocaleProvider";
import { useTouchControls } from "../use-touch-controls";
import { Icon } from "./Icon";

const ProductLightbox = lazy(() =>
  import("./ProductLightbox").then((module) => ({ default: module.ProductLightbox })),
);

export interface GalleryImage {
  url: string | StaticImageData;
  width?: number;
  height?: number;
  alt: string;
  blurDataURL?: string;
}

export interface GalleryVideo {
  url: string;
  /** Shown before it plays; a plain address, as `<video poster>` needs. */
  poster?: string;
}

export interface ProductGalleryProps {
  images: GalleryImage[];
  /** Always the last item. A video file plays in place; any other address opens in a new tab. */
  video?: GalleryVideo | null;
  locale?: Locale;
  /** How wide the main picture is on the page. */
  sizes?: string;
  unoptimized?: boolean;
  className?: string;
}

type Item = { kind: "image"; image: GalleryImage } | { kind: "video"; video: GalleryVideo };

const videoFile = /\.(mp4|webm|m4v|mov|ogv)$/i;

/** Whether the browser can play the address itself, rather than it being a page such as YouTube. */
function isVideoFile(url: string) {
  try {
    return videoFile.test(new URL(url, "http://local").pathname);
  } catch {
    return false;
  }
}

const sourceOf = (url: GalleryImage["url"]) => (typeof url === "string" ? url : url.src);

/**
 * The product page's pictures: a 3:4 main picture with thumbnails at the inline start on wide screens
 * and in a row under it on phones. Touch screens swipe in the reading direction, with dots and a
 * counter; mice cross-fade and zoom toward the pointer. The main picture opens ProductLightbox.
 */
export function ProductGallery({
  images,
  video,
  locale,
  sizes = "(min-width: 1024px) 52vw, (min-width: 768px) 44vw, 100vw",
  unoptimized,
  className,
}: ProductGalleryProps) {
  const { dir, num, t } = useLocale(locale);
  const touch = useTouchControls();
  const reduced = useReducedMotionSafe();
  const items: Item[] = [
    ...images.map((image) => ({ kind: "image" as const, image })),
    ...(video ? [{ kind: "video" as const, video }] : []),
  ];
  const count = items.length;
  const swipe = touch && count > 1;
  const [viewportRef, carousel] = useEmblaCarousel({
    direction: dir,
    breakpoints: { "(prefers-reduced-motion: reduce)": { duration: 0 } },
  });
  const [chosen, setChosen] = useState(0);
  const selected = Math.min(chosen, Math.max(0, count - 1));
  const [zoom, setZoom] = useState<{ x: number; y: number } | null>(null);
  const [lightbox, setLightbox] = useState<{ open: boolean } | null>(null);
  const openers = useRef<(HTMLButtonElement | null)[]>([]);
  const thumbs = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    if (!carousel) return;
    const onSelect = () => setChosen(carousel.selectedScrollSnap());
    carousel.on("select", onSelect);
    return () => {
      carousel.off("select", onSelect);
    };
  }, [carousel]);

  const showingVideo = items[selected]?.kind === "video";
  useEffect(() => {
    if (swipe) carousel?.scrollTo(selected);
  }, [carousel, selected, swipe]);
  useEffect(() => {
    if (!showingVideo) videoRef.current?.pause();
  }, [showingVideo]);

  const label = (index: number) =>
    items[index]?.kind === "video"
      ? t("video")
      : `${t("image")} ${num(index + 1)} ${t("imageOf")} ${num(count)}`;

  function select(index: number) {
    setZoom(null);
    setChosen(index);
  }

  function moveThumb(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    const forward = dir === "rtl" ? "ArrowLeft" : "ArrowRight";
    const back = dir === "rtl" ? "ArrowRight" : "ArrowLeft";
    const next =
      event.key === forward || event.key === "ArrowDown"
        ? (index + 1) % count
        : event.key === back || event.key === "ArrowUp"
          ? (index - 1 + count) % count
          : event.key === "Home"
            ? 0
            : event.key === "End"
              ? count - 1
              : null;
    if (next === null) return;
    event.preventDefault();
    select(next);
    const button = thumbs.current?.querySelectorAll("button").item(next);
    button?.focus();
  }

  function zoomAt(event: PointerEvent<HTMLDivElement>) {
    if (touch || event.pointerType !== "mouse" || items[selected]?.kind !== "image") return;
    const box = event.currentTarget.getBoundingClientRect();
    if (!box.width || !box.height) return;
    const x = ((event.clientX - box.left) / box.width) * 100;
    const y = ((event.clientY - box.top) / box.height) * 100;
    setZoom({ x: Math.min(100, Math.max(0, x)), y: Math.min(100, Math.max(0, y)) });
  }

  return (
    <div
      dir={dir}
      role="group"
      aria-roledescription="carousel"
      aria-label={t("gallery")}
      className={cx(
        "grid gap-3 md:gap-4",
        // The thumbnails' column. Without them the only picture would stand in it.
        count > 1 && "md:grid-cols-[4.5rem_minmax(0,1fr)]",
        className,
      )}
    >
      <div
        className="relative order-1 md:order-2"
        onPointerMove={zoomAt}
        onPointerLeave={() => setZoom(null)}
      >
        <div
          ref={swipe ? viewportRef : undefined}
          data-gallery-viewport
          className={cx(
            "relative aspect-product overflow-hidden rounded-lg bg-surface-sunken",
            swipe && "touch-pan-y",
          )}
        >
          <div className={cx("h-full", swipe ? "flex" : "grid grid-cols-1 grid-rows-1")}>
            {count === 0 && (
              <div className="grid size-full place-items-center text-ink-muted" aria-hidden>
                <Icon name="hanger" size={56} />
              </div>
            )}
            {items.map((item, index) => {
              const active = index === selected;
              return (
                <div
                  key={item.kind === "image" ? `${sourceOf(item.image.url)}-${index}` : "video"}
                  data-gallery-slide={index}
                  aria-hidden={!active || undefined}
                  inert={!active || undefined}
                  className={cx(
                    "relative min-w-0 overflow-hidden",
                    swipe
                      ? "shrink-0 grow-0 basis-full"
                      : "col-start-1 row-start-1 transition-opacity",
                    !swipe && (active ? "z-1 opacity-100" : "opacity-0"),
                    !swipe && !reduced && "duration-base",
                    !swipe && reduced && "duration-0",
                  )}
                >
                  {item.kind === "image" ? (
                    <>
                      <Image
                        src={item.image.url}
                        alt={item.image.alt}
                        fill
                        sizes={sizes}
                        priority={index === 0}
                        placeholder={item.image.blurDataURL ? "blur" : "empty"}
                        blurDataURL={item.image.blurDataURL}
                        unoptimized={unoptimized}
                        data-product-cover={active || undefined}
                        style={
                          active && zoom
                            ? { transformOrigin: `${zoom.x}% ${zoom.y}%`, transform: "scale(2)" }
                            : undefined
                        }
                        className={cx(
                          "object-cover",
                          reduced ? "duration-0" : "transition-transform duration-base",
                        )}
                      />
                      <button
                        ref={(button) => {
                          openers.current[index] = button;
                        }}
                        type="button"
                        tabIndex={active ? 0 : -1}
                        aria-label={`${t("openImage")} ${item.image.alt}`}
                        aria-haspopup="dialog"
                        className="absolute inset-0 size-full cursor-zoom-in rounded-lg focus-visible:-outline-offset-2"
                        onClick={() => setLightbox({ open: true })}
                      />
                    </>
                  ) : (
                    <GalleryVideoItem
                      video={item.video}
                      videoRef={videoRef}
                      label={t("video")}
                      watch={t("watchVideo")}
                    />
                  )}
                </div>
              );
            })}
          </div>
        </div>
        {count > 1 && (
          <>
            <span
              aria-hidden
              data-gallery-counter
              className="absolute end-3 top-3 z-2 rounded-pill bg-surface-raised/90 px-2.5 py-0.5 text-caption text-ink tabular-nums md:hidden"
            >
              {`${num(selected + 1)} / ${num(count)}`}
            </span>
            <div
              aria-hidden
              data-gallery-dots
              className="pointer-events-none absolute inset-x-0 bottom-3 z-2 flex justify-center md:hidden"
            >
              <div className="flex items-center gap-1.5 rounded-pill bg-surface-raised/90 px-2 py-1.5">
                {items.map((_, index) => (
                  <span
                    key={index}
                    className={cx(
                      "rounded-pill",
                      index === selected ? "size-2 bg-ink" : "size-1.5 bg-ink-muted",
                    )}
                  />
                ))}
              </div>
            </div>
            <span aria-live="polite" aria-atomic="true" className="sr-only">
              {label(selected)}
            </span>
          </>
        )}
      </div>
      {count > 1 && (
        <div className="relative order-2 min-w-0 md:order-1">
          <div
            ref={thumbs}
            data-gallery-thumbs
            className="flex gap-2 overflow-x-auto pb-1 md:absolute md:inset-0 md:flex-col md:overflow-x-visible md:overflow-y-auto md:pb-0"
          >
            {items.map((item, index) => (
              <button
                key={index}
                type="button"
                tabIndex={index === selected ? 0 : -1}
                aria-label={label(index)}
                aria-current={index === selected || undefined}
                className={cx(
                  "relative aspect-product w-16 shrink-0 overflow-hidden rounded-sm border-[1.5px] bg-surface-sunken md:w-full",
                  index === selected
                    ? "border-secondary"
                    : "border-transparent hover:border-line-strong",
                )}
                onClick={() => select(index)}
                onKeyDown={(event) => moveThumb(event, index)}
              >
                {item.kind === "image" ? (
                  <Image
                    src={item.image.url}
                    alt=""
                    fill
                    sizes="72px"
                    unoptimized={unoptimized}
                    className="object-cover"
                  />
                ) : (
                  <span className="grid size-full place-items-center text-ink" aria-hidden>
                    <PlayMark />
                  </span>
                )}
              </button>
            ))}
          </div>
        </div>
      )}
      {lightbox && (
        <Suspense fallback={null}>
          <ProductLightbox
            open={lightbox.open}
            index={Math.min(selected, images.length - 1)}
            slides={images.map((image) => ({
              src: sourceOf(image.url),
              alt: image.alt,
              width: image.width,
              height: image.height,
            }))}
            dir={dir}
            reducedMotion={reduced}
            labels={{
              viewer: t("imageViewer"),
              close: t("close"),
              previous: t("previous"),
              next: t("next"),
              zoomIn: t("zoomIn"),
              zoomOut: t("zoomOut"),
            }}
            onClose={() => setLightbox({ open: false })}
            onView={select}
            onExited={() => openers.current[selected]?.focus()}
          />
        </Suspense>
      )}
    </div>
  );
}

function GalleryVideoItem({
  video,
  videoRef,
  label,
  watch,
}: {
  video: GalleryVideo;
  videoRef: RefObject<HTMLVideoElement | null>;
  label: string;
  watch: string;
}) {
  if (isVideoFile(video.url))
    return (
      <video
        ref={videoRef}
        controls
        playsInline
        preload="none"
        poster={video.poster}
        aria-label={label}
        className="absolute inset-0 size-full bg-surface-sunken object-contain"
      >
        <source src={video.url} />
      </video>
    );
  return (
    <div className="absolute inset-0 grid place-items-center">
      {video.poster && (
        // A plain address that Next.js did not optimise; the frame keeps it from moving anything.
        // eslint-disable-next-line @next/next/no-img-element
        <img src={video.poster} alt="" className="absolute inset-0 size-full object-cover" />
      )}
      <a
        href={video.url}
        target="_blank"
        rel="noopener noreferrer"
        className="relative flex items-center gap-2 rounded-pill bg-surface-raised px-5 py-3 font-medium text-ink shadow-md"
      >
        <PlayMark />
        {watch}
      </a>
    </div>
  );
}

/** A play triangle that never mirrors: it shows the medium, not a direction. */
function PlayMark() {
  return (
    <svg viewBox="0 0 24 24" width={20} height={20} aria-hidden fill="currentColor">
      <path d="M8 5.5v13l10.5-6.5L8 5.5z" />
    </svg>
  );
}
