import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useState } from "react";
import { type PickerItem, SearchPicker, type SearchPickerProps } from "./SearchPicker";

const abaya = { id: 1, label: "عباية", detail: "٩٠٠ ج.م" };
const dress = { id: 2, label: "فستان" };
const bag = { id: 3, label: "شنطة" };

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

/** Keeps the chosen ones, as a form would. */
function Sample({
  chosen = [],
  onChange,
  ...rest
}: Partial<SearchPickerProps<PickerItem>> & { chosen?: PickerItem[] }) {
  const [value, setValue] = useState(chosen);
  return (
    <SearchPicker
      label="المنتجات"
      max={200}
      onSearch={vi.fn()}
      results={[abaya, dress]}
      {...rest}
      chosen={value}
      onChange={(next) => {
        setValue(next);
        onChange?.(next);
      }}
    />
  );
}

const field = () => screen.getByRole("combobox", { name: "المنتجات" });
const type = (text: string) => fireEvent.change(field(), { target: { value: text } });
const wait = (ms: number) => act(() => vi.advanceTimersByTime(ms));
const press = (key: string) => fireEvent.keyDown(field(), { key });
const active = () => {
  const id = field().getAttribute("aria-activedescendant");
  return id ? document.getElementById(id) : null;
};

describe("SearchPicker", () => {
  it("searches once she stops typing, not for every letter", () => {
    const onSearch = vi.fn();
    render(<Sample onSearch={onSearch} />);
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
    type("ع");
    wait(100);
    type("عبا ");
    wait(100);
    expect(onSearch).not.toHaveBeenCalled();
    wait(400);
    expect(onSearch).toHaveBeenCalledExactlyOnceWith("عبا");
    expect(screen.getAllByRole("option")).toHaveLength(2);
    expect(screen.getByRole("option", { name: /عباية/ })).toHaveTextContent("٩٠٠ ج.م");
  });

  it("adds and takes away with the arrow keys and Enter, and never sends the form", () => {
    const onChange = vi.fn();
    const onSubmit = vi.fn((event: React.FormEvent) => event.preventDefault());
    render(
      <form onSubmit={onSubmit}>
        <Sample onChange={onChange} />
      </form>,
    );
    type("ف");
    wait(400);
    // Enter without a row does nothing, also not in the form.
    expect(press("Enter")).toBe(false);
    expect(onChange).not.toHaveBeenCalled();
    press("ArrowDown");
    expect(active()).toHaveTextContent("عباية");
    press("ArrowDown");
    press("ArrowDown");
    expect(active()).toHaveTextContent("عباية");
    press("ArrowUp");
    expect(active()).toHaveTextContent("فستان");
    press("Enter");
    expect(onChange).toHaveBeenLastCalledWith([dress]);
    expect(active()).toHaveAttribute("aria-selected", "true");
    press("Enter");
    expect(onChange).toHaveBeenLastCalledWith([]);
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("closes on Escape and keeps what she typed", () => {
    render(<Sample />);
    type("ف");
    wait(400);
    expect(field()).toHaveAttribute("aria-expanded", "true");
    expect(press("Escape")).toBe(false);
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
    expect(field()).toHaveValue("ف");
    press("ArrowDown");
    expect(screen.getByRole("listbox")).toBeInTheDocument();
  });

  it("shows the chosen ones as chips with their number, and moves the focus on when one goes", () => {
    render(<Sample chosen={[abaya, dress, bag]} />);
    const list = screen.getByRole("list", { name: /المنتجات/ });
    expect(within(list).getAllByRole("listitem")).toHaveLength(3);
    expect(screen.getByText("تم الاختيار: ٣")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "إزالة فستان" }));
    expect(screen.getByRole("button", { name: "إزالة شنطة" })).toHaveFocus();
    fireEvent.click(screen.getByRole("button", { name: "إزالة شنطة" }));
    expect(screen.getByRole("button", { name: "إزالة عباية" })).toHaveFocus();
    fireEvent.click(screen.getByRole("button", { name: "إزالة عباية" }));
    expect(field()).toHaveFocus();
    expect(screen.queryByText(/تم الاختيار/)).not.toBeInTheDocument();
  });

  it("says how many are left near the end, and takes no more than the limit", () => {
    const onChange = vi.fn();
    render(<Sample max={2} chosen={[bag]} onChange={onChange} />);
    expect(screen.getByText(/يمكنكِ إضافة: ١/)).toBeInTheDocument();
    type("ف");
    wait(400);
    fireEvent.click(screen.getByRole("option", { name: /عباية/ }));
    expect(onChange).toHaveBeenLastCalledWith([bag, abaya]);
    expect(screen.getByText(/وصلتِ إلى الحد الأقصى/)).toBeInTheDocument();
    const other = screen.getByRole("option", { name: /فستان/ });
    expect(other).toHaveAttribute("aria-disabled", "true");
    fireEvent.click(other);
    expect(onChange).toHaveBeenCalledTimes(1);
    // One that is chosen can still go.
    fireEvent.click(screen.getByRole("option", { name: /عباية/ }));
    expect(onChange).toHaveBeenLastCalledWith([bag]);
  });

  it("says that it is searching, that nothing was found, and offers to try a failed search again", () => {
    const onRetry = vi.fn();
    const { rerender } = render(<Sample results={undefined} />);
    type("ف");
    wait(400);
    expect(screen.getByRole("status")).toHaveTextContent("جارٍ البحث");
    rerender(<Sample results={[]} />);
    expect(screen.getByRole("status")).toHaveTextContent("لا توجد نتائج");
    rerender(<Sample results={undefined} failed onRetry={onRetry} />);
    expect(screen.getByRole("status")).toHaveTextContent("تعذّر البحث");
    fireEvent.click(screen.getByRole("button", { name: "إعادة المحاولة" }));
    expect(onRetry).toHaveBeenCalledOnce();
  });

  it("only shows the chosen ones when it is disabled", () => {
    render(<Sample chosen={[abaya]} disabled />);
    expect(field()).toBeDisabled();
    expect(screen.getByText("عباية")).toBeInTheDocument();
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  it("ties its mistake to the field", () => {
    render(<Sample error="اختاري منتجاً واحداً على الأقل" />);
    expect(field()).toHaveAttribute("aria-invalid", "true");
    expect(field()).toHaveAccessibleDescription("اختاري منتجاً واحداً على الأقل");
  });
});
