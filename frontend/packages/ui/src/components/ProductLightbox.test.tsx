import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";
import { ProductLightbox } from "./ProductLightbox";

/** The library's frame: its own root with its buttons, and nothing that keeps Tab inside. */
vi.mock("yet-another-react-lightbox", () => ({
  default: ({ open }: { open: boolean }) =>
    open ? (
      <div className="yarl__root">
        <button type="button">zoom</button>
        <button type="button" disabled>
          zoom out
        </button>
        <button type="button">close</button>
      </div>
    ) : null,
}));
vi.mock("yet-another-react-lightbox/plugins/zoom", () => ({ default: () => undefined }));
vi.mock("yet-another-react-lightbox/styles.css", () => ({}));

const labels = { viewer: "", close: "", previous: "", next: "", zoomIn: "", zoomOut: "" };
const viewer = (open: boolean, onClose = vi.fn()) => (
  <>
    <button type="button">behind</button>
    <ProductLightbox
      open={open}
      index={0}
      slides={[]}
      dir="rtl"
      labels={labels}
      onClose={onClose}
    />
  </>
);

it("goes round its own buttons with Tab and Shift+Tab, never to the page behind", async () => {
  render(viewer(true));
  const zoom = screen.getByRole("button", { name: "zoom" });
  const close = screen.getByRole("button", { name: "close" });
  close.focus();
  await userEvent.tab();
  expect(zoom).toHaveFocus();
  await userEvent.tab({ shift: true });
  expect(close).toHaveFocus();
});

it("still closes with Escape when no button has focus, such as one that has just switched off", async () => {
  const onClose = vi.fn();
  const { rerender } = render(viewer(true, onClose));
  expect(document.body).toHaveFocus();
  await userEvent.keyboard("{Escape}");
  expect(onClose).toHaveBeenCalledOnce();

  rerender(viewer(false, onClose));
  await userEvent.keyboard("{Escape}");
  expect(onClose).toHaveBeenCalledOnce();
});
