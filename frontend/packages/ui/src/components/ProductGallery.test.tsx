import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { type ReactNode, useEffect, useRef } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ProductGallery } from "./ProductGallery";

/**
 * The real viewer needs layout the test browser does not have (the e2e covers it). This one keeps
 * its contract: a dialog while open, Escape closes it, and `exited` follows the close.
 */
vi.mock("yet-another-react-lightbox", () => ({
  default: function FakeLightbox(props: {
    open: boolean;
    close(): void;
    index: number;
    slides: { alt: string }[];
    labels: Record<string, string>;
    portal: { container: { dir: string } };
    on: { exited?(): void };
  }): ReactNode {
    const dialog = useRef<HTMLDivElement>(null);
    const wasOpen = useRef(false);
    useEffect(() => {
      if (props.open) dialog.current?.focus();
      else if (wasOpen.current) props.on.exited?.();
      wasOpen.current = props.open;
    });
    if (!props.open) return null;
    return (
      <div
        ref={dialog}
        role="dialog"
        tabIndex={-1}
        dir={props.portal.container.dir}
        aria-label={props.labels.Lightbox}
        onKeyDown={(event) => event.key === "Escape" && props.close()}
      >
        {props.slides[props.index]?.alt}
      </div>
    );
  },
}));
vi.mock("yet-another-react-lightbox/plugins/zoom", () => ({ default: () => undefined }));
vi.mock("yet-another-react-lightbox/styles.css", () => ({}));

const images = Array.from({ length: 4 }, (_, index) => ({
  url: `/dress-${index + 1}.webp`,
  width: 1200,
  height: 1600,
  alt: `Dress ${index + 1}`,
}));
const video = { url: "/uploads/dress.mp4", poster: "/dress-1.webp" };

function reduceMotion() {
  vi.stubGlobal(
    "matchMedia",
    vi.fn((query: string) => ({
      matches: query === "(prefers-reduced-motion: reduce)",
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })),
  );
}

const slideOf = (element: HTMLElement) => element.closest<HTMLElement>("[data-gallery-slide]");

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("ProductGallery", () => {
  it("shows the picture whose thumbnail she chooses", async () => {
    render(<ProductGallery images={images} locale="en" />);

    expect(screen.getByRole("img", { name: "Dress 1" })).toBeVisible();
    await userEvent.click(screen.getByRole("button", { name: "Image 3 of 4" }));

    expect(screen.getByRole("button", { name: "Image 3 of 4" })).toHaveAttribute(
      "aria-current",
      "true",
    );
    expect(screen.getByRole("img", { name: "Dress 3" })).toHaveAttribute("data-product-cover");
    expect(screen.queryByRole("img", { name: "Dress 1" })).toBeNull();
    expect(screen.getByText("Image 3 of 4")).toHaveAttribute("aria-live", "polite");
  });

  it.each([
    ["ar", "صورة ١ من ٤", "صورة ٢ من ٤", "ArrowLeft", "ArrowRight"],
    ["en", "Image 1 of 4", "Image 2 of 4", "ArrowRight", "ArrowLeft"],
  ] as const)(
    "moves between thumbnails with the arrow keys in %s",
    async (locale, first, second, next, previous) => {
      render(<ProductGallery images={images} locale={locale} />);
      const one = screen.getByRole("button", { name: first });
      const two = screen.getByRole("button", { name: second });

      one.focus();
      await userEvent.keyboard(`{${next}}`);
      expect(two).toHaveFocus();
      expect(two).toHaveAttribute("aria-current", "true");
      await userEvent.keyboard(`{${previous}}`);
      expect(one).toHaveFocus();
      await userEvent.keyboard("{ArrowDown}");
      expect(two).toHaveFocus();
      await userEvent.keyboard("{End}");
      expect(screen.getAllByRole("button", { current: true })[0]).toHaveFocus();
    },
  );

  it("counts in Arabic digits and keeps the video last, with its own control", async () => {
    const { container } = render(<ProductGallery images={images} video={video} locale="ar" />);

    expect(container.querySelector("[data-gallery-counter]")).toHaveTextContent("١ / ٥");
    await userEvent.click(screen.getByRole("button", { name: "صورة ٢ من ٥" }));
    expect(container.querySelector("[data-gallery-counter]")).toHaveTextContent("٢ / ٥");

    const thumbnails = container.querySelectorAll("[data-gallery-thumbs] button");
    expect(thumbnails).toHaveLength(5);
    expect(thumbnails[4]).toHaveAccessibleName("فيديو المنتج");
    const player = container.querySelector("video");
    expect(player).toHaveAttribute("controls");
    expect(player).not.toHaveAttribute("autoplay");
    expect(player).toHaveAttribute("preload", "none");
    await userEvent.click(thumbnails[4] as HTMLElement);
    expect(slideOf(player as HTMLElement)).not.toHaveAttribute("aria-hidden");
  });

  it.each([
    ["one picture", images.slice(0, 1)],
    ["no picture", []],
  ])("keeps no column for thumbnails with %s", (_, few) => {
    const { container, rerender } = render(<ProductGallery images={few} locale="ar" />);
    const gallery = screen.getByRole("group");

    expect(container.querySelector("[data-gallery-thumbs]")).toBeNull();
    expect(gallery.className).not.toContain("grid-cols");
    rerender(<ProductGallery images={images} locale="ar" />);
    expect(container.querySelector("[data-gallery-thumbs]")).not.toBeNull();
    expect(gallery.className).toContain("md:grid-cols-[4.5rem_minmax(0,1fr)]");
  });

  it("opens a video page that the browser cannot play in a new tab", () => {
    render(
      <ProductGallery
        images={images}
        video={{ url: "https://www.youtube.com/watch?v=abc" }}
        locale="en"
      />,
    );
    const link = screen.getByText("Watch the video").closest("a");
    expect(link).toHaveAttribute("target", "_blank");
    expect(link).toHaveAttribute("rel", "noopener noreferrer");
  });

  it("opens the viewer on click and Enter, and Escape gives focus back", async () => {
    render(<ProductGallery images={images} locale="ar" />);
    const opener = screen.getByRole("button", { name: "اعرضي الصورة كاملة: Dress 1" });

    await userEvent.click(opener);
    const dialog = await screen.findByRole("dialog", { name: "عرض الصور" });
    expect(dialog).toHaveAttribute("dir", "rtl");
    await userEvent.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(opener).toHaveFocus();

    await userEvent.click(screen.getByRole("button", { name: "صورة ٢ من ٤" }));
    const second = screen.getByRole("button", { name: "اعرضي الصورة كاملة: Dress 2" });
    second.focus();
    await userEvent.keyboard("{Enter}");
    expect(await screen.findByRole("dialog")).toHaveTextContent("Dress 2");
    await userEvent.keyboard("{Escape}");
    await waitFor(() => expect(second).toHaveFocus());
  });

  it("zooms toward the pointer with a mouse", () => {
    render(<ProductGallery images={images} locale="en" />);
    const picture = screen.getByRole("img", { name: "Dress 1" });
    const stage = picture.closest("[data-gallery-viewport]")?.parentElement;
    if (!stage) throw new Error("Gallery stage is missing");
    vi.spyOn(stage, "getBoundingClientRect").mockReturnValue(new DOMRect(0, 0, 300, 400));

    fireEvent.pointerMove(stage, { pointerType: "mouse", clientX: 75, clientY: 300 });
    expect(picture).toHaveStyle({ transform: "scale(2)", transformOrigin: "25% 75%" });
    expect(picture).toHaveClass("transition-transform");
    expect(slideOf(picture)).toHaveClass("duration-base");

    fireEvent.pointerLeave(stage, { pointerType: "mouse" });
    expect(picture.style.transform).toBe("");
  });

  it("changes pictures and zoom at once with reduced motion", async () => {
    reduceMotion();
    render(<ProductGallery images={images} locale="en" />);
    const picture = screen.getByRole("img", { name: "Dress 1" });

    expect(picture).not.toHaveClass("transition-transform");
    expect(picture).toHaveClass("duration-0");
    expect(slideOf(picture)).toHaveClass("duration-0");
    expect(slideOf(picture)).not.toHaveClass("duration-base");

    await userEvent.click(screen.getByRole("button", { name: "Image 2 of 4" }));
    expect(screen.getByRole("img", { name: "Dress 2" })).toBeVisible();
  });
});
