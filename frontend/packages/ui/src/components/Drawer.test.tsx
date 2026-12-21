import { render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { Drawer } from "./Drawer";

it("shows a named bottom sheet with space for the safe area", () => {
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  render(
    <Drawer open side="bottom" onClose={vi.fn()} label="اختاري المقاس">
      المقاسات
    </Drawer>,
  );
  const sheet = screen.getByRole("dialog", { name: "اختاري المقاس" });
  expect(sheet).toHaveClass("pb-[env(safe-area-inset-bottom)]");
  expect(sheet.querySelector("[data-sheet-handle]")).toBeInTheDocument();
});
