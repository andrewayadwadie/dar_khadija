import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { Chip } from "./Chip";
import { ColorSwatches } from "./ColorSwatches";
import { SizePicker } from "./SizePicker";

describe("SizePicker", () => {
  const sizes = ["S", { label: "M", disabled: true }, "L"];

  it("is one choice, moved with the arrow keys, skipping sold-out sizes", async () => {
    const onChange = vi.fn();
    render(<SizePicker label="المقاس" sizes={sizes} defaultValue="S" onChange={onChange} />);
    expect(screen.getByRole("group", { name: /المقاس/ })).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: "M" })).toBeDisabled();
    await userEvent.tab();
    expect(screen.getByRole("radio", { name: "S" })).toHaveFocus();
    await userEvent.keyboard("{ArrowDown}");
    expect(screen.getByRole("radio", { name: "L" })).toBeChecked();
    expect(onChange).toHaveBeenCalledExactlyOnceWith("L");
    expect(screen.getByRole("group", { name: /المقاس: L/ })).toBeInTheDocument();
  });

  it("keeps its value when controlled, and starts empty without one", async () => {
    const { rerender } = render(<SizePicker sizes={sizes} value="S" />);
    await userEvent.click(screen.getByRole("radio", { name: "L" }));
    expect(screen.getByRole("radio", { name: "S" })).toBeChecked();
    rerender(<SizePicker key="new" sizes={sizes} />);
    for (const radio of screen.getAllByRole("radio")) expect(radio).not.toBeChecked();
  });

  it("two pickers on one page do not disturb each other", async () => {
    render(
      <>
        <SizePicker label="أ" sizes={["S"]} defaultValue="S" />
        <SizePicker label="ب" sizes={["L"]} />
      </>,
    );
    await userEvent.click(screen.getByRole("radio", { name: "L" }));
    expect(screen.getByRole("radio", { name: "S" })).toBeChecked();
  });
});

describe("ColorSwatches", () => {
  const colors = [
    { name: "وردي", hex: "pink" },
    { name: "أسود", hex: "black" },
    { name: "أبيض", hex: "white", disabled: true },
  ];

  it("names every colour and starts on the first", async () => {
    const onChange = vi.fn();
    render(<ColorSwatches label="اللون" colors={colors} onChange={onChange} />);
    expect(screen.getByRole("radio", { name: "وردي" })).toBeChecked();
    expect(screen.getByRole("radio", { name: "أبيض" })).toBeDisabled();
    await userEvent.click(screen.getByRole("radio", { name: "أسود" }));
    expect(onChange).toHaveBeenCalledWith("أسود");
    expect(screen.getByRole("group", { name: "اللون: أسود" })).toBeInTheDocument();
  });

  it("strikes a sold-out colour through and says so", () => {
    render(<ColorSwatches colors={colors} disabledLabel="نفدت الكمية" />);
    const white = screen.getByRole("radio", { name: "أبيض, نفدت الكمية" });
    expect(white).toBeDisabled();
    expect(white.parentElement?.querySelector("span[aria-hidden]")).toHaveClass(
      "peer-disabled:block",
    );
  });

  it("has a name without a label", () => {
    render(<ColorSwatches colors={colors} />);
    expect(screen.getByRole("group", { name: "اللون" })).toBeInTheDocument();
  });
});

describe("Chip", () => {
  it("says whether it is on", async () => {
    const onClick = vi.fn();
    render(
      <Chip selected onClick={onClick}>
        ميدي
      </Chip>,
    );
    const chip = screen.getByRole("button", { name: "ميدي", pressed: true });
    await userEvent.click(chip);
    expect(onClick).toHaveBeenCalledOnce();
  });

  it("names what its remove button removes", async () => {
    const onRemove = vi.fn();
    render(<Chip onRemove={onRemove}>ميدي</Chip>);
    await userEvent.click(screen.getByRole("button", { name: "إزالة ميدي" }));
    expect(onRemove).toHaveBeenCalledOnce();
  });
});
