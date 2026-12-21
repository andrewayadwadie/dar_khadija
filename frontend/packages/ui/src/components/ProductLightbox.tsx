"use client";

import Lightbox from "yet-another-react-lightbox";
import Zoom from "yet-another-react-lightbox/plugins/zoom";
import "yet-another-react-lightbox/styles.css";

export interface LightboxSlide {
  src: string;
  alt: string;
  width?: number;
  height?: number;
}

export interface ProductLightboxLabels {
  viewer: string;
  close: string;
  previous: string;
  next: string;
  zoomIn: string;
  zoomOut: string;
}

export interface ProductLightboxProps {
  open: boolean;
  index: number;
  slides: LightboxSlide[];
  /** The page's direction: swipes and arrow keys follow it. */
  dir: "rtl" | "ltr";
  labels: ProductLightboxLabels;
  /** No sliding, fading or zoom animation; pictures change at once. */
  reducedMotion?: boolean;
  onClose(): void;
  onView?(index: number): void;
  /** After the closing animation, when focus can go back to the picture that opened it. */
  onExited?(): void;
}

/** The page's own colours, so the viewer looks like part of the shop in both themes. */
const colours = {
  "--yarl__color_backdrop": "var(--surface)",
  "--yarl__color_button": "var(--ink-muted)",
  "--yarl__color_button_active": "var(--ink)",
  "--yarl__color_button_disabled": "var(--ink-subtle)",
} as const;

/**
 * Pictures full screen, with pinch, wheel and double-tap zoom. Opened from ProductGallery; loaded only
 * when she first opens it.
 */
export function ProductLightbox({
  open,
  index,
  slides,
  dir,
  labels,
  reducedMotion,
  onClose,
  onView,
  onExited,
}: ProductLightboxProps) {
  const single = slides.length <= 1;
  return (
    <Lightbox
      open={open}
      close={onClose}
      index={index}
      slides={slides}
      plugins={[Zoom]}
      zoom={{ maxZoomPixelRatio: 2, scrollToZoom: true }}
      carousel={{ finite: single }}
      render={single ? { buttonPrev: () => null, buttonNext: () => null } : undefined}
      animation={
        reducedMotion ? { fade: 0, swipe: 0, navigation: 0, zoom: 0 } : { fade: 250, swipe: 400 }
      }
      controller={{ closeOnBackdropClick: true }}
      portal={{ container: { dir } }}
      labels={{
        Lightbox: labels.viewer,
        Close: labels.close,
        Previous: labels.previous,
        Next: labels.next,
        "Zoom in": labels.zoomIn,
        "Zoom out": labels.zoomOut,
      }}
      on={{ view: ({ index: shown }) => onView?.(shown), exited: onExited }}
      styles={{ root: colours }}
    />
  );
}
