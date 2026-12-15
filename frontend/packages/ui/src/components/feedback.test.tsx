import { act, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Alert } from "./Alert";
import { Modal } from "./Modal";
import { Skeleton } from "./Skeleton";
import { Toast } from "./Toast";

describe("Alert", () => {
  it("interrupts only for errors", () => {
    const { rerender } = render(<Alert title="تم">اتحفظ</Alert>);
    expect(screen.getByRole("status")).toHaveTextContent("تم");
    rerender(<Alert tone="danger">حصلت مشكلة</Alert>);
    expect(screen.getByRole("alert")).toHaveTextContent("حصلت مشكلة");
  });

  it("can be closed", async () => {
    const onClose = vi.fn();
    render(<Alert onClose={onClose}>x</Alert>);
    await userEvent.click(screen.getByRole("button", { name: "إغلاق" }));
    expect(onClose).toHaveBeenCalledOnce();
  });
});

describe("Toast", () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  it("has its live region before the message, so it is read out", () => {
    const { rerender } = render(
      <Toast open={false} onClose={vi.fn()}>
        اتضاف للحقيبة
      </Toast>,
    );
    const region = screen.getByRole("status");
    expect(region).toBeEmptyDOMElement();
    rerender(
      <Toast open onClose={vi.fn()}>
        اتضاف للحقيبة
      </Toast>,
    );
    expect(region).toHaveTextContent("اتضاف للحقيبة");
  });

  it("closes itself, but waits while the pointer is on it", () => {
    const onClose = vi.fn();
    render(
      <Toast open onClose={onClose}>
        x
      </Toast>,
    );
    fireEvent.mouseEnter(screen.getByRole("status"));
    act(() => void vi.advanceTimersByTime(20_000));
    expect(onClose).not.toHaveBeenCalled();
    fireEvent.mouseLeave(screen.getByRole("status"));
    act(() => void vi.advanceTimersByTime(5000));
    expect(onClose).toHaveBeenCalledOnce();
  });
});

describe("Modal", () => {
  beforeEach(() => {
    // jsdom has no modal dialogs; the browser tests check the real ones.
    HTMLDialogElement.prototype.showModal = function () {
      this.open = true;
    };
    HTMLDialogElement.prototype.close = function () {
      this.open = false;
      this.dispatchEvent(new Event("close"));
    };
  });

  it("is named by its title and closes with its button", async () => {
    const onClose = vi.fn();
    const modal = (open: boolean) => (
      <Modal open={open} onClose={onClose} title="حذف المنتج" footer={<button>حذف</button>}>
        متأكدة
      </Modal>
    );
    const { rerender } = render(modal(false));
    expect(screen.queryByRole("dialog")).toBeNull();
    rerender(modal(true));
    expect(screen.getByRole("dialog", { name: "حذف المنتج" })).toHaveTextContent("متأكدة");
    await userEvent.click(screen.getByRole("button", { name: "إغلاق" }));
    expect(onClose).toHaveBeenCalledOnce();
  });
});

it("Skeleton is hidden from screen readers", () => {
  const { container } = render(<Skeleton className="h-4" />);
  expect(container.firstElementChild).toHaveAttribute("aria-hidden", "true");
});
