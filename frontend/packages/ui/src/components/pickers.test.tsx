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

  it("lets her choose a sold-out size where a page allows it, and reads it out as sold out", async () => {
    const onChange = vi.fn();
    render(
      <SizePicker
        label="المقاس"
        sizes={["S", { label: "M", soldOut: true }, { label: "L", disabled: true }]}
        soldOutLabel="نفدت الكمية"
        disabledLabel="غير متوفر بهذا اللون"
        onChange={onChange}
      />,
    );
    const medium = screen.getByRole("radio", { name: "M, نفدت الكمية" });
    expect(medium).toBeEnabled();
    expect(medium).not.toHaveAttribute("aria-disabled");
    expect(medium.nextElementSibling).toHaveClass("border-dashed", "line-through");
    expect(screen.getByRole("radio", { name: "L, غير متوفر بهذا اللون" })).toBeDisabled();

    await userEvent.click(medium);
    expect(medium).toBeChecked();
    expect(medium.nextElementSibling).toHaveClass("line-through");
    expect(onChange).toHaveBeenLastCalledWith("M");

    await userEvent.click(screen.getByRole("radio", { name: "S" }));
    expect(screen.getByRole("radio", { name: "S" }).nextElementSibling).not.toHaveClass(
      "line-through",
    );
    await userEvent.keyboard("{ArrowDown}");
    expect(medium).toBeChecked();
    expect(medium).toHaveFocus();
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
    expect(white.parentElement?.querySelector("span[aria-hidden]")).toBeInTheDocument();
  });

  it("lets her choose a sold-out colour where a page allows it, and keeps its slash", async () => {
    render(
      <ColorSwatches
        colors={[
          { name: "وردي", hex: "pink" },
          { name: "أبيض", hex: "white", soldOut: true },
        ]}
        soldOutLabel="نفدت الكمية"
      />,
    );
    const white = screen.getByRole("radio", { name: "أبيض, نفدت الكمية" });
    const slash = (radio: HTMLElement) => radio.parentElement?.querySelector("span[aria-hidden]");
    expect(white).toBeEnabled();
    expect(white).not.toHaveAttribute("aria-disabled");
    expect(slash(white)).toBeInTheDocument();
    expect(slash(screen.getByRole("radio", { name: "وردي" }))).toBeNull();

    await userEvent.tab();
    await userEvent.keyboard("{ArrowDown}");
    expect(white).toBeChecked();
    expect(slash(white)).toBeInTheDocument();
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
