import { render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { Button } from "./Button";
import { STICKY_BAR_SPACE, StickyActionBar } from "./StickyActionBar";

afterEach(() => document.documentElement.style.removeProperty(STICKY_BAR_SPACE));

it("keeps a closed bar out of reach: off screen, inert and silent", () => {
  render(
    <StickyActionBar open={false} label="إضافة سريعة إلى الحقيبة">
      <Button>أضيفي إلى الحقيبة</Button>
    </StickyActionBar>,
  );
  const bar = document.querySelector("section") as HTMLElement;
  expect(bar).toHaveAttribute("inert");
  expect(bar).toHaveAttribute("aria-hidden", "true");
  expect(bar).toHaveClass("motion-safe:translate-y-[calc(100%+1px)]", "motion-reduce:opacity-0");
  expect(screen.queryByRole("button")).toBeNull();
  expect(document.documentElement.style.getPropertyValue(STICKY_BAR_SPACE)).toBe("");
});

it("slides in with transform only, above the safe area, and makes room on the page", () => {
  const { rerender } = render(
    <StickyActionBar open label="إضافة سريعة إلى الحقيبة" className="md:hidden">
      <Button>أضيفي إلى الحقيبة</Button>
    </StickyActionBar>,
  );
  const bar = screen.getByRole("region", { name: "إضافة سريعة إلى الحقيبة" });
  expect(bar).not.toHaveAttribute("inert");
  expect(bar).toHaveClass(
    "fixed",
    "bottom-0",
    "translate-y-0",
    "md:hidden",
    "pb-[calc(0.75rem+env(safe-area-inset-bottom))]",
  );
  expect(screen.getByRole("button", { name: "أضيفي إلى الحقيبة" })).toBeVisible();
  expect(document.documentElement.style.getPropertyValue(STICKY_BAR_SPACE)).toBe("0px");

  rerender(
    <StickyActionBar open={false} label="إضافة سريعة إلى الحقيبة">
      <Button>أضيفي إلى الحقيبة</Button>
    </StickyActionBar>,
  );
  expect(document.documentElement.style.getPropertyValue(STICKY_BAR_SPACE)).toBe("");
});

it("scrolls a control clear when it opens over the one the keyboard just reached", () => {
  const page = (open: boolean) => (
    <>
      <a href="/ar">رابط</a>
      <StickyActionBar open={open} label="إضافة سريعة إلى الحقيبة">
        <Button>أضيفي إلى الحقيبة</Button>
      </StickyActionBar>
    </>
  );
  const { rerender } = render(page(false));
  const link = screen.getByRole("link");
  const scrollIntoView = vi.fn();
  link.scrollIntoView = scrollIntoView;
  const matches = vi.spyOn(link, "matches").mockReturnValue(true);
  const height = vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockReturnValue(70);
  const place = vi.spyOn(link, "getBoundingClientRect");
  link.focus();

  // Already above the bar: nothing moves.
  place.mockReturnValue(new DOMRect(0, innerHeight - 200, 100, 40));
  rerender(page(true));
  expect(scrollIntoView).not.toHaveBeenCalled();

  rerender(page(false));
  place.mockReturnValue(new DOMRect(0, innerHeight - 44, 100, 40));
  rerender(page(true));
  expect(scrollIntoView).toHaveBeenCalledWith({ block: "nearest", inline: "nearest" });

  for (const spy of [matches, height, place]) spy.mockRestore();
});
