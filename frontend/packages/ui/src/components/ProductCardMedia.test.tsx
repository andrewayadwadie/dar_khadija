import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { ProductCardMedia } from "./ProductCardMedia";

const images = Array.from({ length: 4 }, (_, index) => ({
  url: `/dress-${index + 1}.webp`,
  width: 480,
  height: 640,
  alt: `Dress angle ${index + 1}`,
}));

describe("ProductCardMedia", () => {
  it("labels and announces the active picture in Arabic", async () => {
    render(<ProductCardMedia images={images} locale="ar" />);

    expect(screen.getAllByRole("button")).toHaveLength(4);
    expect(screen.getByRole("button", { name: "صورة ١ من ٤" })).toHaveAttribute(
      "aria-current",
      "true",
    );
    await userEvent.click(screen.getByRole("button", { name: "صورة ٢ من ٤" }));

    expect(screen.getByRole("button", { name: "صورة ٢ من ٤" })).toHaveAttribute(
      "aria-current",
      "true",
    );
    expect(screen.getByRole("img", { name: "Dress angle 2" })).toBeVisible();
    expect(screen.queryByRole("img", { name: "Dress angle 1" })).toBeNull();
    const announcement = screen.getByText("صورة ٢ من ٤");
    expect(announcement).toHaveAttribute("aria-live", "polite");
  });

  it.each([
    ["ar", "صورة ١ من ٤", "صورة ٢ من ٤", "ArrowLeft", "ArrowRight"],
    ["en", "Image 1 of 4", "Image 2 of 4", "ArrowRight", "ArrowLeft"],
  ] as const)(
    "moves focus and selection with the reading direction in %s",
    async (locale, first, second, next, previous) => {
      render(<ProductCardMedia images={images} locale={locale} />);
      const cover = screen.getByRole("button", { name: first });
      const nextDot = screen.getByRole("button", { name: second });

      await userEvent.tab();
      expect(cover).toHaveFocus();
      await userEvent.keyboard(`{${next}}`);
      expect(nextDot).toHaveFocus();
      expect(nextDot).toHaveAttribute("aria-current", "true");
      await userEvent.keyboard(`{${previous}}`);
      expect(cover).toHaveFocus();
      expect(cover).toHaveAttribute("aria-current", "true");
    },
  );

  it("loads the other images on the first desktop hover and divides the image into zones", () => {
    const { container } = render(<ProductCardMedia images={images} locale="en" />);
    const cover = screen.getByRole("img", { name: "Dress angle 1" });
    const viewport = cover.closest<HTMLElement>("[data-card-viewport]");
    if (!viewport) throw new Error("Product card viewport is missing");
    vi.spyOn(viewport, "getBoundingClientRect").mockReturnValue(new DOMRect(100, 0, 200, 267));
    expect(container.querySelectorAll("img")).toHaveLength(1);

    fireEvent.pointerOver(viewport, { pointerType: "mouse", clientX: 180 });
    fireEvent.pointerMove(viewport, { pointerType: "mouse", clientX: 180 });
    expect(screen.getByRole("img", { name: "Dress angle 2" })).toBeVisible();
    expect(container.querySelectorAll("img")).toHaveLength(4);

    fireEvent.pointerMove(viewport, { pointerType: "mouse", clientX: 285 });
    const last = screen.getByRole("img", { name: "Dress angle 4" });
    expect(last).toBeVisible();
    fireEvent.pointerOut(viewport, { pointerType: "mouse" });
    expect(cover).toBeVisible();
    expect(last).toBeInTheDocument();
    fireEvent.pointerOver(viewport, { pointerType: "mouse", clientX: 180 });
    fireEvent.pointerMove(viewport, { pointerType: "mouse", clientX: 285 });
    expect(screen.getByRole("img", { name: "Dress angle 4" })).toBe(last);
  });

  it("draws the cover with no dot controls when there is only one picture", () => {
    render(<ProductCardMedia images={images.slice(0, 1)} />);
    expect(screen.getByRole("img", { name: "Dress angle 1" })).toBeVisible();
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("keeps the patterned frame when the cover is missing or fails to load", () => {
    const { container, rerender } = render(<ProductCardMedia images={[]} />);
    const pattern = () => container.querySelector('img[alt=""]');
    expect(pattern()).toBeInTheDocument();

    rerender(<ProductCardMedia images={images.slice(0, 1)} />);
    expect(pattern()).toBeNull();
    fireEvent.error(screen.getByRole("img", { name: "Dress angle 1" }));
    expect(pattern()).toBeInTheDocument();
  });
});
